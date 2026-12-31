from collections import defaultdict, deque
import logging
import os
import threading

logger = logging.getLogger("ai_twin.observability")


def _percentile(values: list[float], pct: float) -> float:
    if not values:
        return 0.0
    ordered = sorted(values)
    idx = min(len(ordered) - 1, max(0, int(round((pct / 100.0) * (len(ordered) - 1)))))
    return round(ordered[idx], 2)


class LatencyTracker:
    """Thread-safe bounded rolling latency & error tracker (p50/p95/p99)."""

    def __init__(self, maxlen: int = 1000):
        self._lock = threading.Lock()
        self._global: deque[float] = deque(maxlen=maxlen)
        self._routes: dict[str, deque[float]] = defaultdict(lambda: deque(maxlen=250))
        self.total_requests = 0
        self.error_count = 0

    def record(self, route: str, status_code: int, duration_ms: float) -> None:
        with self._lock:
            self.total_requests += 1
            if status_code >= 500:
                self.error_count += 1
            self._global.append(duration_ms)
            self._routes[route].append(duration_ms)

    def snapshot(self) -> dict:
        with self._lock:
            samples = list(self._global)
            routes = {
                path: {
                    "count": len(durs),
                    "p95_ms": _percentile(list(durs), 95),
                }
                for path, durs in sorted(self._routes.items())
            }
            return {
                "total_requests": self.total_requests,
                "error_count": self.error_count,
                "sample_size": len(samples),
                "p50_ms": _percentile(samples, 50),
                "p95_ms": _percentile(samples, 95),
                "p99_ms": _percentile(samples, 99),
                "routes": routes,
            }


latency_tracker = LatencyTracker()


def setup_opentelemetry(app) -> bool:
    """
    Lazily configure OpenTelemetry FastAPI tracing when OTEL_EXPORTER_OTLP_ENDPOINT is set.
    Degrades gracefully when optional OpenTelemetry packages are not installed.
    """
    endpoint = os.getenv("OTEL_EXPORTER_OTLP_ENDPOINT")
    if not endpoint:
        return False

    try:
        from opentelemetry import trace
        from opentelemetry.exporter.otlp.proto.http.trace_exporter import OTLPSpanExporter
        from opentelemetry.instrumentation.fastapi import FastAPIInstrumentor
        from opentelemetry.sdk.resources import Resource
        from opentelemetry.sdk.trace import TracerProvider
        from opentelemetry.sdk.trace.export import BatchSpanProcessor

        service_name = os.getenv("OTEL_SERVICE_NAME", "twinlabs-backend")
        provider = TracerProvider(resource=Resource.create({"service.name": service_name}))
        provider.add_span_processor(BatchSpanProcessor(OTLPSpanExporter(endpoint=endpoint)))
        trace.set_tracer_provider(provider)
        FastAPIInstrumentor.instrument_app(app)
        logger.info("OpenTelemetry tracing enabled for %s -> %s", service_name, endpoint)
        return True
    except ImportError as exc:
        logger.warning("OTEL_EXPORTER_OTLP_ENDPOINT set but OpenTelemetry packages missing: %s", exc)
        return False
    except Exception as exc:
        logger.warning("OpenTelemetry setup skipped: %s", exc)
        return False
