import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('10.0.0.31', username='subhan', password='subhan')

sftp = ssh.open_sftp()
server_dir = '/var/www/storage/Websites/ca112d5c-9d3c-402e-a130-1b6c631d339c'

print("Uploading bundle...")
sftp.put('update.bundle', '/tmp/update.bundle')
sftp.close()

cmd = f"""
cd {server_dir}
git fetch /tmp/update.bundle refs/heads/main
git merge FETCH_HEAD
rm -f /tmp/update.bundle
git log -n 1 --oneline

export PATH="$HOME/.cargo/bin:$PATH"
cd {server_dir}/rust-server
cargo build --release

cd {server_dir}
export NODE_OPTIONS=""
npx next build --webpack

pm2 restart ca112d5c-9d3c-402e-a130-1b6c631d339c media-downloader-rust
"""

stdin, stdout, stderr = ssh.exec_command(cmd)
while True:
    line = stdout.readline()
    if not line:
        break
    print(line, end="")

err = stderr.read().decode()
if err and "warning" not in err.lower() and "Browserslist" not in err and "Compiling" not in err and "FETCH_HEAD" not in err:
    print("STDERR:", err)

ssh.close()
print("\nDeployment completed.")
