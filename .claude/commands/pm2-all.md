Start all services and open PM2 monitor.
```bash
cd "C:/Users/dadef/projects/python projects/bdb-site/bdb-site" && pm2 start ecosystem.config.cjs && start wt.exe -d "C:/Users/dadef/projects/python projects/bdb-site/bdb-site" powershell -NoExit -c "pm2 monit"
```
