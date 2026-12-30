<?php
// Voor de website: stand opvragen (GET) of wijzigen (POST). Alleen na inloggen.
require_once __DIR__ . '/../private/led.php';
try {
    if (!logged_in()) respond(401, ['ok'=>false,'error'=>'Sessie verlopen. Herlaad en log opnieuw in.']);
    $csrf = $_SESSION['csrf'];
    session_write_close();
    $pdo = led_db();
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (!is_string($_POST['csrf'] ?? null) || !hash_equals($csrf, $_POST['csrf'])) {
            respond(403, ['ok'=>false,'error'=>'Herlaad de pagina en probeer opnieuw.']);
        }
        $doel = $_POST['doel'] ?? '';
        $doelen = $doel === 'beide' ? devices() : (in_array($doel, devices(), true) ? [$doel] : []);
        $tint = filter_var($_POST['tint'] ?? null, FILTER_VALIDATE_INT, ['options'=>['min_range'=>0,'max_range'=>359]]);
        $hand = $_POST['handmatig'] ?? '';
        if (!$doelen || $tint === false || !in_array($hand, ['0','1'], true)) {
            respond(422, ['ok'=>false,'error'=>'Ongeldige instelling']);
        }
        $plaatsen = implode(',', array_fill(0, count($doelen), '?'));   // 1 opdracht: beide huizen veranderen samen
        $q = $pdo->prepare("UPDATE led_status SET handmatig=?, tint=?, kijker_op=? WHERE device_id IN ($plaatsen)");
        $q->execute([(int)$hand, $tint, time(), ...$doelen]);
    } elseif ($_SERVER['REQUEST_METHOD'] === 'GET') {
        $pdo->prepare('UPDATE led_status SET kijker_op=?')->execute([time()]);
    } else {
        respond(405, ['ok'=>false,'error'=>'Gebruik GET of POST']);
    }
    respond(200, ['ok'=>true,'huizen'=>led_rijen($pdo)]);
} catch (Throwable $e) {
    error_log('Sensorstation led: '.$e->getMessage());
    respond(500, ['ok'=>false,'error'=>'De ledstrip kon niet ingesteld worden.']);
}
