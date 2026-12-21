@echo on
"c:\Program Files (x86)\Bitvise SSH Client"\BvSsh
start ssh -p 443 -D 1080 -N freevpn.us-gracegert80408
gost -L http://127.0.0.1:8080 -F socks5://127.0.0.1:1080
