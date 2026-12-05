"""Speak one line with edge-tts and write the MP3 to stdout.

/api/speak runs this, so the Node side needs no unofficial edge-tts port.
Input is JSON on stdin:
    {"text": "...", "voice": "tr-TR-EmelNeural", "pitch": "+30Hz", "rate": "+8%"}
"""
import asyncio
import json
import sys

import edge_tts


async def main() -> None:
    # Read bytes, not text: on Windows sys.stdin decodes with the ANSI code page and breaks "ş", "ı".
    request = json.loads(sys.stdin.buffer.read().decode("utf-8"))
    communicate = edge_tts.Communicate(
        request["text"],
        request["voice"],
        pitch=request.get("pitch", "+0Hz"),
        rate=request.get("rate", "+0%"),
    )
    async for chunk in communicate.stream():
        if chunk["type"] == "audio":
            sys.stdout.buffer.write(chunk["data"])
    sys.stdout.buffer.flush()


if __name__ == "__main__":
    asyncio.run(main())
