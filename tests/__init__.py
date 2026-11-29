"""The collector's tests: python3 -m unittest discover -s tests (from the code folder).

A package so the test modules can share fixtures.py. No test touches the network: every tracker
is replaced by recorded answers, and the HTTP tests talk to a server they start on 127.0.0.1.
"""
