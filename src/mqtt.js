import { spawnSync } from 'node:child_process';

function publishArguments({ host, port, topic, message, retain }) {
    return ['-h', host, '-p', String(port), ...(retain ? ['-r'] : []), '-t', topic, '-m', message];
}

function shellQuote(value) {
    return `'${String(value).replaceAll("'", "'\\''")}'`;
}

export function formatPublishCommand(publication) {
    return ['mosquitto_pub', ...publishArguments(publication)].map(shellQuote).join(' ');
}

export function publishMessage(publication) {
    const result = spawnSync('mosquitto_pub', publishArguments(publication), {
        encoding: 'utf8',
        timeout: 5_000,
    });

    if (result.error?.code === 'ENOENT') {
        throw new Error('mosquitto_pub was not found in PATH');
    }
    if (result.error?.code === 'ETIMEDOUT') {
        throw new Error(`MQTT publication timed out for ${publication.host}:${publication.port}`);
    }
    if (result.error) {
        throw result.error;
    }
    if (result.status !== 0) {
        throw new Error(result.stderr.trim() || `mosquitto_pub exited with status ${result.status}`);
    }
}