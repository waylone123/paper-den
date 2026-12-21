@echo off
setlocal
set "PAPER_DEN_START_VIEW=library"
call "%~dp0start.bat"
exit /b %errorlevel%
