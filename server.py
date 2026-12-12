#!/usr/bin/env python3
"""Paikallinen esikatselu. GitHub Pages ei tarvitse tätä: sivu hakee tiedot selaimesta."""

from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)


def main():
    server = None
    for port in range(8080, 8090):
        try:
            server = ThreadingHTTPServer(("127.0.0.1", port), Handler)
            break
        except OSError:
            continue
    if server is None:
        raise SystemExit("Portit 8080–8089 ovat varattuja.")
    print(f"Lautapelikokoelma: http://127.0.0.1:{server.server_address[1]}")
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print("\nSuljetaan.")
    finally:
        server.server_close()


if __name__ == "__main__":
    main()
