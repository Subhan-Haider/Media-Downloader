import paramiko, json

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('10.0.0.31', username='subhan', password='subhan')

cmd = """python3 -c '
import json, urllib.request, urllib.error

# 1. Fetch public library
req = urllib.request.Request("http://127.0.0.1:10001/api/library")
with urllib.request.urlopen(req) as resp:
    data = json.loads(resp.read().decode())
    lib = data.get("library", [])
    print(f"Step 1 - Public visitor sees {len(lib)} items. Any private leaked?: {any(x.get(\"isPrivate\") for x in lib)}")

# 2. Mark one item private for testing
db_path = "/var/www/storage/Websites/ca112d5c-9d3c-402e-a130-1b6c631d339c/data/db.json"
with open(db_path, "r") as f:
    db = json.load(f)

test_id = db["library"][0]["id"]
db["library"][0]["isPrivate"] = True
with open(db_path, "w") as f:
    json.dump(db, f, indent=2)

# 3. Check public library again
with urllib.request.urlopen(req) as resp:
    data = json.loads(resp.read().decode())
    lib = data.get("library", [])
    has_test_id = any(x["id"] == test_id for x in lib)
    print(f"Step 2 - After marking {test_id} private, public visitor sees {len(lib)} items. Contains private item?: {has_test_id}")

# 4. Try direct access to private media as unauthenticated public visitor
try:
    media_req = urllib.request.Request(f"http://127.0.0.1:10001/api/media/{test_id}")
    urllib.request.urlopen(media_req)
    print("Step 3 - Direct access: FAILED (should have been blocked!)")
except urllib.error.HTTPError as e:
    print(f"Step 3 - Direct access to private item blocked with HTTP {e.code} (Correct!)")

# 5. Restore test item back to public
with open(db_path, "r") as f:
    db = json.load(f)
db["library"][0]["isPrivate"] = False
with open(db_path, "w") as f:
    json.dump(db, f, indent=2)

with urllib.request.urlopen(req) as resp:
    data = json.loads(resp.read().decode())
    lib = data.get("library", [])
    print(f"Step 4 - Restored to public. Public visitor sees all {len(lib)} items.")
'"""

stdin, stdout, stderr = ssh.exec_command(cmd)
print("TEST RESULTS:")
print(stdout.read().decode())
err = stderr.read().decode()
if err:
    print("ERR:", err)
ssh.close()
