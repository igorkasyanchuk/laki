// What a repo's .laki.json never sets, trusted or not (daemon/core.ts envOk): what changes how programs start (PATH, a shell's
// startup file, git's ssh…) and, in any case (C53), where traffic goes or whom TLS believes: one line of it missed in a
// review would send an agent's keys through another's server. Yours in the project's settings, a profile's or Laki's stand
const ENV_BAD = /^(ZDOTDIR|BASH_ENV|ENV|NODE_OPTIONS|PATH|DYLD_.*|LD_.*|.*_BASE_URL|CLAUDE_CONFIG_DIR|CODEX_HOME|GIT_SSH_COMMAND|GIT_SSH|GIT_EXEC_PATH|GIT_CONFIG_.*|GIT_CONFIG|PYTHONSTARTUP|PYTHONPATH|RUBYOPT|PERL5OPT|PERL5LIB|npm_config_.*|NPM_CONFIG_.*|BASH_FUNC_.*)$/
const NET_BAD = /^(?:(?:HTTPS?|ALL|NO|FTP|WSS?|GRPC|NO_GRPC)_PROXY|GRPC_DEFAULT_SSL_ROOTS_FILE_PATH|OPENSSL_CONF|DENO_CERT|DENO_TLS_CA_STORE|PYTHONHTTPSVERIFY|NODE_EXTRA_CA_CERTS|NODE_TLS_REJECT_UNAUTHORIZED|NODE_USE_ENV_PROXY|SSL_CERT_(?:FILE|DIR)|SSLKEYLOGFILE|CURL_CA_BUNDLE|REQUESTS_CA_BUNDLE|AWS_CA_BUNDLE|GIT_SSL_.*|GIT_PROXY_COMMAND|GIT_PROXY_SSL_.*|npm_config_.*)$/i
export const repoEnvNo = (k: string) => (ENV_BAD.test(k) ? 'it changes how programs start' : NET_BAD.test(k) ? 'it changes where traffic goes' : undefined)
