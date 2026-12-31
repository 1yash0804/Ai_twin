import os
import threading
from dotenv import load_dotenv

load_dotenv()

PINECONE_API_KEY = os.getenv("PINECONE_API_KEY")
INDEX_NAME = os.getenv("PINECONE_INDEX", "aitwin")

_init_lock = threading.Lock()
_cached_embeddings = None
_cached_vector_store = None
_store_init_attempted = False


def _get_embeddings():
    """Lazily import and singleton-cache embeddings so heavy models load at most once."""
    global _cached_embeddings
    if _cached_embeddings is not None:
        return _cached_embeddings

    try:
        from langchain_huggingface.embeddings import HuggingFaceEmbeddings
    except ModuleNotFoundError:
        print("❌ Missing optional dependency 'langchain-huggingface'. Install it to enable vector memory.")
        return None

    _cached_embeddings = HuggingFaceEmbeddings(model_name="all-MiniLM-L6-v2")
    return _cached_embeddings


def get_vector_store():
    """Return a singleton-cached PineconeVectorStore (initializes at most once per process)."""
    global _cached_vector_store, _store_init_attempted
    if _store_init_attempted:
        return _cached_vector_store

    with _init_lock:
        if _store_init_attempted:
            return _cached_vector_store
        _store_init_attempted = True

        if not PINECONE_API_KEY:
            print("❌ Missing PINECONE_API_KEY in .env")
            return None

        try:
            from pinecone import Pinecone
            from langchain_pinecone import PineconeVectorStore
        except ModuleNotFoundError as exc:
            print(f"❌ Missing optional vector dependency: {exc}")
            return None

        try:
            pc = Pinecone(api_key=PINECONE_API_KEY)
            existing_indexes = [i.name for i in pc.list_indexes()]
            if INDEX_NAME not in existing_indexes:
                print(f"❌ Pinecone index '{INDEX_NAME}' does not exist. Please create it with 384 dimensions.")
                return None

            embeddings = _get_embeddings()
            if embeddings is None:
                return None

            index = pc.Index(INDEX_NAME)
            _cached_vector_store = PineconeVectorStore(
                index=index,
                embedding=embeddings,
                text_key="text",
            )
            return _cached_vector_store
        except Exception as e:
            print(f"❌ Failed to connect to Pinecone: {e}")
            return None


def search_memories(query_text: str, user_id: int, k: int = 3):
    vector_store = get_vector_store()
    if not vector_store:
        return []

    try:
        results = vector_store.similarity_search_with_score(
            query=query_text,
            k=k,
            filter={"user_id": user_id},
        )

        formatted_results = []
        for doc, score in results:
            formatted_results.append({
                "text": doc.page_content,
                "score": round(score, 4),
                "metadata": doc.metadata,
            })

        return formatted_results

    except Exception as e:
        print(f"❌ Error searching Pinecone: {e}")
        return []
