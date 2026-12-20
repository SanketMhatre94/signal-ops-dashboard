@echo off
cd /d "%~dp0"
java Signal.java
if errorlevel 1 pause
