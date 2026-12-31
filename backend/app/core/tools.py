import ast
import datetime
import operator
import os
from typing import Callable

from langchain_core.tools import tool
from app.core.vector_store import get_vector_store

_ALLOWED_BIN_OPS: dict[type[ast.operator], Callable[[float, float], float]] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.FloorDiv: operator.floordiv,
    ast.Mod: operator.mod,
    ast.Pow: operator.pow,
}

_ALLOWED_UNARY_OPS: dict[type[ast.unaryop], Callable[[float], float]] = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def _eval_ast_node(node: ast.AST) -> float:
    if isinstance(node, ast.Expression):
        return _eval_ast_node(node.body)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return float(node.value)
    if isinstance(node, ast.UnaryOp) and type(node.op) in _ALLOWED_UNARY_OPS:
        return _ALLOWED_UNARY_OPS[type(node.op)](_eval_ast_node(node.operand))
    if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_BIN_OPS:
        left = _eval_ast_node(node.left)
        right = _eval_ast_node(node.right)
        if isinstance(node.op, ast.Pow) and abs(right) > 1000:
            raise ValueError("Exponent too large (max magnitude 1000)")
        return _ALLOWED_BIN_OPS[type(node.op)](left, right)
    raise ValueError("Unsupported syntax in mathematical expression")


def safe_eval_math(expression: str) -> float:
    """Safely evaluate a pure arithmetic expression using an AST allowlist."""
    cleaned = (expression or "").strip()
    if not cleaned or len(cleaned) > 200:
        raise ValueError("Expression must be between 1 and 200 characters")
    tree = ast.parse(cleaned, mode="eval")
    return _eval_ast_node(tree)


def get_search_tool():
    """Returns the Tavily Search Tool when TAVILY_API_KEY is configured."""
    if not os.getenv("TAVILY_API_KEY"):
        return None
    from langchain_community.tools.tavily_search import TavilySearchResults

    return TavilySearchResults(max_results=3)


@tool
def get_current_time() -> str:
    """Returns the current server date and time in UTC."""
    now = datetime.datetime.utcnow()
    return now.strftime("%Y-%m-%d %H:%M:%S UTC")


@tool
def safe_calculator(expression: str) -> str:
    """
    Safely evaluate pure arithmetic expressions (numbers and + - * / // % ** ()).
    Never executes arbitrary Python code.
    """
    try:
        result = safe_eval_math(expression)
        if result.is_integer():
            return f"Result: {int(result)}"
        return f"Result: {result}"
    except Exception as exc:
        return f"Error evaluating expression: {exc}"


def _make_search_my_notes_tool(user_id: str | None):
    @tool
    def search_my_notes(query: str) -> str:
        """
        Search specifically through the authenticated user's own long-term vector memory.
        Strictly isolated by user_id to prevent cross-tenant leakage.
        """
        if not user_id:
            return "Memory store unavailable."
        store = get_vector_store()
        if not store:
            return "Memory store unavailable."
        results = store.similarity_search(query, k=3, filter={"user_id": user_id})
        if not results:
            return "No matching memories found."
        return "\n---\n".join([doc.page_content for doc in results])

    return search_my_notes


def get_all_tools(user_id: str | None = None):
    """Returns tenant-isolated, security-hardened tools for the LangGraph agent."""
    tools = [
        get_current_time,
        safe_calculator,
        _make_search_my_notes_tool(user_id),
    ]
    search_tool = get_search_tool()
    if search_tool is not None:
        tools.insert(0, search_tool)
    return tools


# Backward-compatible alias expected by older imports
def get_tools(user_id: str | None = None):
    return get_all_tools(user_id=user_id)
