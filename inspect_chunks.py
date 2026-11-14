import paramiko

ssh = paramiko.SSHClient()
ssh.set_missing_host_key_policy(paramiko.AutoAddPolicy())
ssh.connect('10.0.0.31', port=22, username='subhan', password='subhan', timeout=10)

stdin, stdout, stderr = ssh.exec_command('find /var/www/storage/Websites/ca112d5c-9d3c-402e-a130-1b6c631d339c/.next/static/chunks -name "*subscri*"')
print("Chunks found on server:\n", stdout.read().decode())

stdin2, stdout2, stderr2 = ssh.exec_command('curl -sI http://127.0.0.1:10001/subscriptions')
print("Headers for /subscriptions:\n", stdout2.read().decode())

ssh.close()
