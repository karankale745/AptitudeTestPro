@echo off
setlocal
cd /d "%~dp0"
echo =============================================
echo       APTITUDE TEST PRO - STARTUP
echo =============================================
where py >nul 2>nul
if errorlevel 1 (
  echo Python Launcher not found. Install Python 3.10 or newer and enable Add Python to PATH.
  pause
  exit /b 1
)
if not exist .venv\Scripts\python.exe py -3 -m venv .venv
if errorlevel 1 (
  echo Could not create virtual environment.
  pause
  exit /b 1
)
call .venv\Scripts\activate.bat
python -m pip install --upgrade pip
if errorlevel 1 goto install_error
pip install -r requirements.txt
if errorlevel 1 goto install_error
if not exist .env copy .env.example .env >nul
 echo.
echo Starting Aptitude Test Pro at http://127.0.0.1:5000
echo Keep this window open while using the website.
python app.py
if errorlevel 1 goto run_error
pause
exit /b 0
:install_error
echo.
echo Dependency installation failed. Check your internet connection and try again.
pause
exit /b 1
:run_error
echo.
echo Application stopped with an error. Check the message above.
pause
exit /b 1
