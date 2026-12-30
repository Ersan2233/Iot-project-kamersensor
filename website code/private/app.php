<?php
ini_set('display_errors', '0');
ini_set('log_errors', '1');

function cfg(): array {
    static $cfg = null;
    if ($cfg === null) {
        $value = require __DIR__ . '/config.php';
        if (!is_array($value)) throw new RuntimeException('Config ontbreekt');
        $cfg = $value;
    }
    return $cfg;
}
function devices(): array { return ['esp32-1', 'esp32-2']; }
function esc($s): string { return htmlspecialchars((string)$s, ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function security_headers(): void {
    header('Cache-Control: no-store');
    header('X-Content-Type-Options: nosniff');
    header('Referrer-Policy: no-referrer');
    header('X-Frame-Options: DENY');
    header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
}
function respond(int $status, array $response): never {
    security_headers();
    http_response_code($status);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($response, JSON_UNESCAPED_UNICODE | JSON_UNESCAPED_SLASHES);
    exit;
}
function secret(string $name): string {
    $s = cfg()[$name] ?? '';
    if (!is_string($s) || !preg_match('/^[0-9a-f]{64}$/D', $s)) {
        throw new RuntimeException('Ongeldige configuratie: ' . $name);
    }
    return $s;
}
function session_start_safe(): void {
    if (session_status() === PHP_SESSION_ACTIVE) return;
    ini_set('session.use_strict_mode', '1');
    ini_set('session.use_only_cookies', '1');
    session_name('sensorstation_viewer');
    session_set_cookie_params([
        'lifetime' => 0, 'path' => '/', 'secure' => true,
        'httponly' => true, 'samesite' => 'Strict',
    ]);
    session_start();
    if (empty($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(24));
}
function logged_in(): bool {
    session_start_safe();
    return isset($_SESSION['auth'], $_SESSION['expires'])
        && $_SESSION['expires'] > time()
        && hash_equals(hash('sha256', secret('dashboard_key')), (string)$_SESSION['auth']);
}
function require_login(): void {
    if (!logged_in()) respond(401, ['ok'=>false, 'error'=>'Log opnieuw in.']);
    session_write_close();
}
function db(): PDO {
    static $pdo = null;
    if ($pdo !== null) return $pdo;
    $dir = __DIR__ . '/data';
    if (!is_dir($dir) && !mkdir($dir, 0700, true) && !is_dir($dir)) {
        throw new RuntimeException('Kan data-map niet maken');
    }
    $pdo = new PDO('sqlite:' . $dir . '/metingen.sqlite');
    $pdo->setAttribute(PDO::ATTR_ERRMODE, PDO::ERRMODE_EXCEPTION);
    $pdo->setAttribute(PDO::ATTR_DEFAULT_FETCH_MODE, PDO::FETCH_ASSOC);
    $pdo->exec('PRAGMA busy_timeout=5000');
    $pdo->exec('CREATE TABLE IF NOT EXISTS huis_metingen_v2 (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        device_id TEXT NOT NULL,
        temperatuur REAL,
        licht REAL,
        eco2 INTEGER,
        ens_status INTEGER,
        is_test INTEGER,
        sample_id TEXT,
        received_at INTEGER NOT NULL
    )');
    $pdo->exec('CREATE INDEX IF NOT EXISTS idx_huis_time ON huis_metingen_v2 (device_id, received_at)');
    $pdo->exec('CREATE UNIQUE INDEX IF NOT EXISTS idx_huis_sample ON huis_metingen_v2 (device_id, sample_id) WHERE sample_id IS NOT NULL');
    return $pdo;
}
function options(): array {
    $hours = filter_input(INPUT_GET, 'hours', FILTER_VALIDATE_INT);
    if (!in_array($hours, [1,6,24,72,168,720,2160,8760,87600], true)) $hours = 24;
    $kind = $_GET['kind'] ?? 'all';
    if (!in_array($kind, ['all','real','test'], true)) $kind = 'all';
    $filter = match($kind) { 'real' => ' AND is_test=0', 'test' => ' AND is_test=1', default => '' };
    return [$hours, $kind, $filter];
}
