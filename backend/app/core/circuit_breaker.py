import threading
import time


class CircuitBreakerOpenError(RuntimeError):
    """Raised when a protected downstream call is rejected while the breaker is open."""


class CircuitBreaker:
    """Simple thread-safe closed / open / half_open circuit breaker."""

    def __init__(
        self,
        name: str,
        failure_threshold: int = 5,
        recovery_timeout: float = 30.0,
    ):
        self.name = name
        self.failure_threshold = failure_threshold
        self.recovery_timeout = recovery_timeout
        self._lock = threading.Lock()
        self._state = "closed"
        self._failure_count = 0
        self._opened_at: float | None = None
        self._last_error: str | None = None

    def allow_request(self) -> bool:
        with self._lock:
            if self._state == "closed":
                return True
            if self._state == "open":
                if self._opened_at is not None and (time.monotonic() - self._opened_at) >= self.recovery_timeout:
                    self._state = "half_open"
                    return True
                return False
            # half_open: allow probe request
            return True

    def record_success(self) -> None:
        with self._lock:
            self._state = "closed"
            self._failure_count = 0
            self._opened_at = None
            self._last_error = None

    def record_failure(self, error: Exception | str | None = None) -> None:
        with self._lock:
            self._failure_count += 1
            if error is not None:
                self._last_error = str(error)[:240]
            if self._state == "half_open" or self._failure_count >= self.failure_threshold:
                self._state = "open"
                self._opened_at = time.monotonic()

    def status(self) -> dict:
        with self._lock:
            return {
                "name": self.name,
                "state": self._state,
                "failure_count": self._failure_count,
                "failure_threshold": self.failure_threshold,
                "recovery_timeout_seconds": self.recovery_timeout,
                "last_error": self._last_error,
            }


groq_circuit_breaker = CircuitBreaker("groq_llm", failure_threshold=5, recovery_timeout=30.0)
