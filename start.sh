#!/usr/bin/env bash
# Lance Al Qouran en local : ./start.sh  puis http://localhost:3200
cd "$(dirname "$0")"
exec node server.js
