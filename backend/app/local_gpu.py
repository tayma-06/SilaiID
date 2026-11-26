"""Single-process admission control for the shared local GPU.

The research backend runs one uvicorn worker. This prevents overlapping web
Qwen and FASHN requests; it does not control independently launched CLI tools.
"""
from threading import Lock

slot = Lock()
