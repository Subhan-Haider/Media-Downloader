import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('10.0.0.31', port=22, username='subhan', password='subhan', timeout=10)

def run(cmd):
    print(f"--- Running: {cmd} ---")
    stdin, stdout, stderr = ssh.exec_command(cmd)
    out = stdout.read().decode('utf-8', errors='replace')
    err = stderr.read().decode('utf-8', errors='replace')
    if out: print("STDOUT:\n", out)
    if err: print("STDERR:\n", err)

run("curl -sI 'http://127.0.0.1:10001/api/media/bd2459c96ef30b5c'")
run("curl -sI 'http://127.0.0.1:10001/api/media/bd2459c96ef30b5c?download=true'")
run("grep -n 'bd2459c96ef30b5c' /var/www/storage/Websites/ca112d5c-9d3c-402e-a130-1b6c631d339c/data/db.json -A 10 -B 2")
run("ls -la /var/www/storage/Websites/ca112d5c-9d3c-402e-a130-1b6c631d339c/data/library/ | tail -n 20")
run("pm2 logs ca112d5c-9d3c-402e-a130-1b6c631d339c --lines 40 --nostream")

ssh.close()
