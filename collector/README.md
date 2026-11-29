# collector

One module per tracker (GitHub, Redmine, Bugzilla), each turning its records into
the one record format the page reads, plus the code that merges them and keeps the
daily history. Python 3.12 standard library only; the token is read from the
environment and never printed.
