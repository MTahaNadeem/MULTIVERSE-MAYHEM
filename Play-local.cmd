@echo off
cd /d "%~dp0"
where py >nul 2>&1
if errorlevel 1 (set "PYEXE=python") else (set "PYEXE=py -3")
%PYEXE% -c "import http.server,webbrowser; server=http.server.ThreadingHTTPServer(('127.0.0.1',0),http.server.SimpleHTTPRequestHandler); webbrowser.open('http://127.0.0.1:'+str(server.server_port)+'/'); server.serve_forever()"
pause
