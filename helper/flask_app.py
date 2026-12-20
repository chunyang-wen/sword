# flask_app.py
import ipaddress
import os
import select
import socket
from urllib.parse import urlparse

import OpenSSL.crypto
from flask import Flask, jsonify, request
from flask_cors import CORS
from OpenSSL import SSL

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": "*"}})


def is_private_or_reserved_ip(ip_str):
    addr = ipaddress.ip_address(ip_str)
    if getattr(addr, "ipv4_mapped", None):
        addr = addr.ipv4_mapped
    return (
        addr.is_private
        or addr.is_loopback
        or addr.is_link_local
        or addr.is_multicast
        or addr.is_reserved
        or addr.is_unspecified
    )


def parse_target(value, fallback_port):
    input_val = value.strip()
    if not input_val:
        raise ValueError("Enter a hostname or URL.")

    if "://" not in input_val:
        url = urlparse(f"https://{input_val}")
    else:
        url = urlparse(input_val)

    if not url.hostname:
        raise ValueError("Enter a valid hostname or URL.")

    hostname = url.hostname.strip("[]")
    if hostname.lower() == "localhost" or hostname.lower().endswith(".local"):
        raise ValueError("Private or local hostnames are not permitted.")

    port = url.port if url.port is not None else fallback_port
    if not isinstance(port, int) or port < 1 or port > 65535:
        raise ValueError("Port must be between 1 and 65535.")

    return hostname, port


def resolve_public_address(host, port):
    try:
        ipaddress.ip_address(host)
        if is_private_or_reserved_ip(host):
            raise ValueError("Private, loopback, or reserved IP addresses are not permitted.")
        return host
    except ValueError as err:
        if "not permitted" in str(err):
            raise

    infos = socket.getaddrinfo(host, port, type=socket.SOCK_STREAM)
    if not infos:
        raise ValueError("Unable to resolve hostname.")

    addresses = []
    for _, _, _, _, sockaddr in infos:
        ip_str = sockaddr[0]
        if is_private_or_reserved_ip(ip_str):
            raise ValueError("Target resolves to a private or reserved IP address.")
        addresses.append(ip_str)
    return addresses[0]


def get_tunnelled_socket(host, address, port):
    proxy_env = os.environ.get("http_proxy") or os.environ.get("HTTP_PROXY")

    if proxy_env:
        proxy_url = urlparse(proxy_env)
        proxy_host = proxy_url.hostname
        proxy_port = proxy_url.port or 3128

        sock = socket.socket(socket.AF_INET, socket.SOCK_STREAM)
        sock.settimeout(10.0)
        try:
            sock.connect((proxy_host, proxy_port))
            connect_req = f"CONNECT {host}:{port} HTTP/1.1\r\nHost: {host}:{port}\r\n\r\n"
            sock.sendall(connect_req.encode("utf-8"))

            response = b""
            while b"\r\n\r\n" not in response:
                chunk = sock.recv(4096)
                if not chunk:
                    break
                response += chunk

            if not response.startswith(b"HTTP/1.1 200") and not response.startswith(b"HTTP/1.0 200"):
                status_line = response.split(b"\r\n")[0].decode("utf-8", errors="replace")
                raise RuntimeError(f"Proxy tunnel failed: {status_line}")

            return sock
        except Exception:
            sock.close()
            raise
    else:
        family = socket.AF_INET6 if ":" in address else socket.AF_INET
        sock = socket.socket(family, socket.SOCK_STREAM)
        sock.settimeout(10.0)
        try:
            sock.connect((address, port))
            return sock
        except Exception:
            sock.close()
            raise


def get_certificate_chain(host, port):
    address = resolve_public_address(host, port)
    context = SSL.Context(SSL.TLS_CLIENT_METHOD)
    context.set_verify(SSL.VERIFY_NONE, lambda *args: True)

    sock = get_tunnelled_socket(host, address, port)
    ssl_sock = SSL.Connection(context, sock)
    ssl_sock.set_connect_state()
    ssl_sock.set_tlsext_host_name(host.encode("utf-8"))

    try:
        while True:
            try:
                ssl_sock.do_handshake()
                break
            except SSL.WantReadError:
                readable, _, _ = select.select([sock], [], [], 10.0)
                if not readable:
                    raise socket.timeout("TLS handshake timed out (WantRead)")
            except SSL.WantWriteError:
                _, writable, _ = select.select([], [sock], [], 10.0)
                if not writable:
                    raise socket.timeout("TLS handshake timed out (WantWrite)")

        chain = ssl_sock.get_peer_cert_chain()
        if not chain:
            return []
        certs = []
        for cert in chain:
            pem = OpenSSL.crypto.dump_certificate(OpenSSL.crypto.FILETYPE_PEM, cert)
            certs.append(pem.decode("utf-8"))
        return certs
    finally:
        ssl_sock.close()


@app.route("/api/certificate", methods=["GET"])
def get_certificate():
    target = request.args.get("target", "")
    port_val = request.args.get("port", "443")

    try:
        try:
            port = int(port_val)
        except ValueError as err:
            raise ValueError("Port must be between 1 and 65535.") from err

        host, port = parse_target(target, port)
        certificates = get_certificate_chain(host, port)

        return jsonify({
            "host": host,
            "port": port,
            "certificates": certificates,
        })
    except Exception as e:
        error_msg = str(e) or repr(e)
        return jsonify({"error": error_msg}), 400


if __name__ == "__main__":
    app.run(port=5000)
