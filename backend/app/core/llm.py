import operator
import os
import re
from typing import Annotated, AsyncIterator, Literal, Sequence, TypedDict

from dotenv import load_dotenv
from langchain_core.messages import AIMessage, BaseMessage, HumanMessage, SystemMessage
from langchain_groq import ChatGroq
from langgraph.graph import END, StateGraph
from langgraph.prebuilt import ToolNode

from app.core.circuit_breaker import CircuitBreakerOpenError, groq_circuit_breaker
from app.core.tools import get_all_tools

load_dotenv()
GROQ_API_KEY = os.getenv("GROQ_API_KEY")
DEFAULT_GROQ_MODEL = os.getenv("GROQ_MODEL", "qwen/qwen3.8-27b")


class AgentState(TypedDict):
    messages: Annotated[Sequence[BaseMessage], operator.add]
    model_type: Literal["general"]
    adapter_name: str | None
    tools_enabled: bool
    user_id: str | None


def get_llm(
    model_type: str = "general",
    adapter_name: str | None = None,
    purpose: Literal["conversation", "structured"] = "conversation",
):
    api_key = os.getenv("GROQ_API_KEY") or GROQ_API_KEY
    if not api_key:
        raise RuntimeError("GROQ_API_KEY is required for all LLM operations.")

    temperature = 0 if purpose == "structured" else 0.2

    return ChatGroq(
        temperature=temperature,
        model_name=DEFAULT_GROQ_MODEL,
        groq_api_key=api_key,
        timeout=30.0,
        max_retries=2,
    )


def _clean_response(text: str) -> str:
    """Strip leaked raw function call XML tags from model output."""
    text = re.sub(r"<function=\w+>.*?</function>", "", text, flags=re.DOTALL)
    text = re.sub(r"^\s*\{.*?\}\s*", "", text, flags=re.DOTALL)
    return text.strip()


def _build_system_prompt(
    context: list,
    system_context: str | None = None,
    owner_name: str | None = None,
    persona_bio: str | None = None,
    style_examples: str | None = None,
) -> str:
    if system_context is not None:
        knowledge_block = system_context
    else:
        knowledge_block = "\n\n".join([f"- {item.get('text', '')}" for item in context])

    identity_line = (
        f"You are the personal AI Twin of {owner_name}."
        if owner_name
        else "You are a personal AI Twin assistant."
    )
    if persona_bio:
        identity_line += f" About your owner: {persona_bio}"

    style_section = f"\n\n{style_examples}" if style_examples else ""

    return f"""
{identity_line}

[YOUR BRAIN / CONTEXT]
{knowledge_block}{style_section}

[RULES]
1. Use the [RELEVANT PAST MEMORIES] section when available.
2. Help track tasks, commitments, deadlines, and key context clearly.
3. If writing style examples are provided, mirror your owner's exact tone, phrasing, and length.
4. Use tools only when external data is required.
5. Be direct, helpful, and concise.
6. Never output raw function call syntax like <function=...> in your replies.
"""


def _build_initial_messages(
    query: str,
    context: list,
    history: list,
    system_context: str | None = None,
    owner_name: str | None = None,
    persona_bio: str | None = None,
    style_examples: str | None = None,
) -> list[BaseMessage]:
    system_text = _build_system_prompt(
        context=context,
        system_context=system_context,
        owner_name=owner_name,
        persona_bio=persona_bio,
        style_examples=style_examples,
    )
    formatted_history: list[BaseMessage] = []
    for msg in history:
        role = msg.get("role")
        content = msg.get("content")
        if role == "user":
            formatted_history.append(HumanMessage(content=content))
        elif role == "assistant":
            formatted_history.append(AIMessage(content=content))

    return [SystemMessage(content=system_text)] + formatted_history + [HumanMessage(content=query)]


def call_model(state: AgentState):
    messages = state["messages"]
    tools_enabled = state.get("tools_enabled", True)
    user_id = state.get("user_id")
    llm = get_llm(model_type="general", purpose="conversation")

    if tools_enabled:
        tools = get_all_tools(user_id=user_id)
        try:
            llm_with_tools = llm.bind_tools(tools)
            response = llm_with_tools.invoke(messages)
            if not (hasattr(response, "tool_calls") and response.tool_calls):
                response = AIMessage(content=_clean_response(str(response.content)))
            return {"messages": [response], "tools_enabled": True}
        except Exception as exc:
            print(f"⚠️ Tool binding failed: {exc}")
            response = llm.invoke(messages)
            return {
                "messages": [AIMessage(content=_clean_response(str(response.content)))],
                "tools_enabled": False,
            }
    else:
        response = llm.invoke(messages)
        return {
            "messages": [AIMessage(content=_clean_response(str(response.content)))],
            "tools_enabled": False,
        }


def should_continue(state: AgentState):
    if not state.get("tools_enabled", True):
        return END

    last_message = state["messages"][-1]
    if hasattr(last_message, "tool_calls") and last_message.tool_calls:
        return "tools"

    return END


def generate_answer(
    query: str,
    context: list = [],
    history: list = [],
    model_type: str = "general",
    adapter_name: str | None = None,
    system_context: str | None = None,
    owner_name: str | None = None,
    persona_bio: str | None = None,
    style_examples: str | None = None,
    user_id: str | None = None,
):
    initial_messages = _build_initial_messages(
        query=query,
        context=context,
        history=history,
        system_context=system_context,
        owner_name=owner_name,
        persona_bio=persona_bio,
        style_examples=style_examples,
    )

    workflow = StateGraph(AgentState)
    workflow.add_node("agent", call_model)
    workflow.add_node("tools", ToolNode(get_all_tools(user_id=user_id)))
    workflow.set_entry_point("agent")
    workflow.add_conditional_edges(
        "agent", should_continue, {"tools": "tools", END: END}
    )
    workflow.add_edge("tools", "agent")

    app = workflow.compile()

    inputs: AgentState = {
        "messages": initial_messages,
        "model_type": "general",
        "adapter_name": None,
        "tools_enabled": True,
        "user_id": user_id,
    }

    if not groq_circuit_breaker.allow_request():
        return "AI service is temporarily unavailable due to upstream errors. Please retry shortly."

    try:
        result = app.invoke(inputs)
        groq_circuit_breaker.record_success()
        final_content = result["messages"][-1].content
        return _clean_response(str(final_content))
    except Exception as exc:
        groq_circuit_breaker.record_failure(exc)
        print(f"❌ Generation failed: {exc}")
        return "Sorry, something went wrong while generating the response."


async def stream_answer(
    query: str,
    context: list = [],
    history: list = [],
    system_context: str | None = None,
    owner_name: str | None = None,
    persona_bio: str | None = None,
    style_examples: str | None = None,
) -> AsyncIterator[str]:
    """Stream text deltas directly from Groq for low-latency SSE Twin chat."""
    initial_messages = _build_initial_messages(
        query=query,
        context=context,
        history=history,
        system_context=system_context,
        owner_name=owner_name,
        persona_bio=persona_bio,
        style_examples=style_examples,
    )
    if not groq_circuit_breaker.allow_request():
        raise CircuitBreakerOpenError("AI service circuit breaker is open; please retry shortly.")

    llm = get_llm(model_type="general", purpose="conversation")
    try:
        async for chunk in llm.astream(initial_messages):
            content = getattr(chunk, "content", "")
            if not content:
                continue
            text = str(content)
            if "<function=" in text or "</function>" in text:
                text = re.sub(r"</?function[^>]*>", "", text)
            if text:
                yield text
        groq_circuit_breaker.record_success()
    except Exception as exc:
        groq_circuit_breaker.record_failure(exc)
        raise
