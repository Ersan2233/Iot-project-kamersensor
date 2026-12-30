<?php
// Voor de ESP32: vraagt met zijn API-sleutel op wat de ledstrip moet doen.
require_once __DIR__ . '/../private/led.php';
try {
    if ($_SERVER['REQUEST_METHOD'] !== 'GET') respond(405, ['ok'=>false,'error'=>'Gebruik GET']);
    $id = $_GET['device_id'] ?? '';
    $key = $_SERVER['HTTP_X_API_KEY'] ?? '';
    $verwacht = is_string($id) && in_array($id, devices(), true) ? (cfg()['api_keys'][$id] ?? '') : '';
    if (!is_string($verwacht) || !preg_match('/^[0-9a-f]{64}$/D', $verwacht) || !is_string($key) || !hash_equals($verwacht, $key)) {
        respond(401, ['ok'=>false,'error'=>'Onbekend apparaat of verkeerde API-sleutel']);
    }
    $pdo = led_db();
    $q = $pdo->prepare('SELECT * FROM led_status WHERE device_id=?');
    $q->execute([$id]);
    $r = $q->fetch();
    if (time() - (int)$r['esp_op'] >= 10) {
        $pdo->prepare('UPDATE led_status SET esp_op=? WHERE device_id=?')->execute([time(), $id]);
    }
    $kijkt = time() - (int)$r['kijker_op'] < LED_KIJKER_SECONDEN;
    respond(200, ['ok'=>true,'handmatig'=>(int)$r['handmatig'],'tint'=>(int)$r['tint'],'wacht_ms'=>$kijkt ? 1000 : 10000]);
} catch (Throwable $e) {
    error_log('Sensorstation led_api: '.$e->getMessage());
    respond(500, ['ok'=>false,'error'=>'Serverfout']);
}
