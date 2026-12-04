@echo off
title Bot WhatsApp
if not exist node_modules (
  echo Instalando dependencias...
  call npm install
)
node index.js
pause
