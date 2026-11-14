import subprocess
import paramiko
import os
import sys
import json

print("Step 1: Creating git bundle...")
bundle_path = os.path.abspath("patch.bundle")
if os.path.exists(bundle_path):
    os.remove(bundle_path)

subprocess.check_call(["git", "bundle", "create", "patch.bundle", "HEAD", "main"])

print("Step 2: Connecting to server 10.0.0.31 via SSH/SFTP...")
ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect("10.0.0.31", username="subhan", password="subhan")
sftp = ssh.open_sftp()

remote_app_dir = "/var/www/storage/Websites/ca112d5c-9d3c-402e-a130-1b6c631d339c"
remote_bundle = f"{remote_app_dir}/patch.bundle"

print("Step 3: Uploading git bundle...")
sftp.put(bundle_path, remote_bundle)

# Also update db.json to ensure totpRequired is set to false for existing users
try:
    with sftp.open(f"{remote_app_dir}/data/db.json", "r") as f:
        db = json.load(f)
    for u in db.get("users", []):
        u["totpRequired"] = False
    with sftp.open(f"{remote_app_dir}/data/db.json", "w") as f:
        json.dump(db, f, indent=2)
    print("Updated db.json: set totpRequired=False for all users so 2FA is optional.")
except Exception as e:
    print(f"db.json update notice: {e}")

sftp.close()

def run_remote(cmd):
    print(f"\n--- Running: {cmd} ---", flush=True)
    stdin, stdout, stderr = ssh.exec_command(cmd)
    while True:
        line = stdout.readline()
        if not line:
            break
        print(line, end="", flush=True)
    err = stderr.read().decode()
    if err and "warning" not in err.lower():
        print(f"STDERR: {err}", flush=True)
    status = stdout.channel.recv_exit_status()
    if status != 0:
        print(f"Command failed with exit status {status}", flush=True)
        return False
    return True

print("Step 4: Fetching and merging bundle on remote...")
merge_cmd = f"cd {remote_app_dir} && git fetch {remote_bundle} main:incoming_patch && git merge incoming_patch --ff-only"
if not run_remote(merge_cmd):
    run_remote(f"cd {remote_app_dir} && git reset --hard incoming_patch")

print("Step 5: Building Next.js on remote...")
build_cmd = f"cd {remote_app_dir} && NODE_OPTIONS=\"\" npx next build --webpack"
if not run_remote(build_cmd):
    print("Build failed!")
    sys.exit(1)

print("Step 6: Restarting PM2 process...")
restart_cmd = f"cd {remote_app_dir} && pm2 restart ca112d5c-9d3c-402e-a130-1b6c631d339c"
run_remote(restart_cmd)

# Cleanup
if os.path.exists(bundle_path):
    os.remove(bundle_path)

ssh.close()
print("\n=== DEPLOYMENT COMPLETE! ===", flush=True)
