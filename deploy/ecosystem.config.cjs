module.exports = {
  apps: [{
    name: 'exito-metas-api',
    cwd: '/opt/exito-metas/current',
    script: '/opt/exito-metas/current/apps/api/dist/server.js',
    interpreter: '/usr/local/bin/node',
    node_args: '--env-file=/opt/exito-metas/runtime.env',
    restart_delay: 2000,
  }],
};
