<?php
// Bediening van de ledstrips. Gebruikt dezelfde database als de metingen, in een eigen tabel.
require_once __DIR__ . '/app.php';

const LED_ONLINE_SECONDEN = 40;     // langer niets gehoord = strip niet verbonden
const LED_KIJKER_SECONDEN = 20;     // zolang iemand de site open heeft, vraagt de ESP32 vaker

function led_db(): PDO {
    $pdo = db();
    $pdo->exec('CREATE TABLE IF NOT EXISTS led_status (
        device_id TEXT PRIMARY KEY,
        handmatig INTEGER NOT NULL DEFAULT 0,
        tint INTEGER NOT NULL DEFAULT 200,
        kijker_op INTEGER NOT NULL DEFAULT 0,
        esp_op INTEGER NOT NULL DEFAULT 0
    )');
    $maak = $pdo->prepare('INSERT OR IGNORE INTO led_status (device_id) VALUES (?)');
    if ((int)$pdo->query('SELECT COUNT(*) FROM led_status')->fetchColumn() < count(devices())) {
        foreach (devices() as $id) $maak->execute([$id]);
    }
    return $pdo;
}

function led_rijen(PDO $pdo): array {
    $uit = [];
    foreach (devices() as $id) {
        $q = $pdo->prepare('SELECT * FROM led_status WHERE device_id=?');
        $q->execute([$id]);
        $r = $q->fetch();
        $uit[] = [
            'id' => $id,
            'handmatig' => (int)$r['handmatig'] === 1,
            'tint' => (int)$r['tint'],
            'verbonden' => time() - (int)$r['esp_op'] < LED_ONLINE_SECONDEN,
        ];
    }
    return $uit;
}
