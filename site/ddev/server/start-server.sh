#!/bin/sh
# Starts the server of the test site: its SSH server, then its Docker engine.
#
# The app signs in to its "localhost" server with the key in its storage (storage/app/ssh/keys, the volume mounted
# here at /app-ssh). On the first start this makes that key pair, hands the private key to the app's user (uid 9999)
# and keeps the public key beside the keys folder (the app rewrites that folder from its database at each start);
# every start lets that public key in for root. The key never leaves the project's volumes.
set -eu
KEY=/app-ssh/keys/id.root@host.docker.internal
mkdir -p /app-ssh/keys /app-ssh/mux
if [ ! -s /app-ssh/authorized-key.pub ]; then
  rm -f "$KEY" "$KEY.pub"
  ssh-keygen -t ed25519 -q -N '' -C coolify -f "$KEY"
  mv "$KEY.pub" /app-ssh/authorized-key.pub
  chmod 600 "$KEY"
fi
install -m 600 /app-ssh/authorized-key.pub /root/.ssh/authorized_keys
chown -R 9999:9999 /app-ssh
chmod 700 /app-ssh /app-ssh/keys /app-ssh/mux
/usr/sbin/sshd -e
exec dockerd-entrypoint.sh dockerd --host=unix:///var/run/docker.sock
