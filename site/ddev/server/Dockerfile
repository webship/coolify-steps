# The one server the self-hosted PaaS of the test site manages: a Docker engine of its own (Docker in Docker) with an
# SSH server, which is how the app reaches every server. Root may sign in with a key only, never a password. The
# tools the app checks for on a server (curl, git, jq) are in the image, so its validation installs nothing.
ARG ENGINE_IMAGE=docker:29.10.2-dind
FROM ${ENGINE_IMAGE}
RUN apk add --no-cache openssh-server openssh-keygen bash curl git jq \
 && ssh-keygen -A \
 && sed -i 's/^root:!/root:*/' /etc/shadow \
 && mkdir -p /root/.ssh /data/coolify \
 && chmod 700 /root/.ssh \
 && printf '%s\n' 'PermitRootLogin prohibit-password' 'PasswordAuthentication no' 'KbdInteractiveAuthentication no' 'AllowTcpForwarding yes' 'MaxSessions 50' 'MaxStartups 50:30:100' > /etc/ssh/sshd_config.d/webship.conf
COPY start-server.sh /usr/local/bin/start-server.sh
RUN chmod 755 /usr/local/bin/start-server.sh
EXPOSE 22
ENTRYPOINT ["/usr/local/bin/start-server.sh"]
