<?php
require_once __DIR__ . '/../private/app.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    header('Allow: POST');
    respond(405, ['ok'=>false, 'error'=>'Gebruik POST']);
}
if ((int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 4096) respond(413, ['ok'=>false, 'error'=>'Te groot']);
try {
    $id = $_POST['device_id'] ?? '';
    $key = $_SERVER['HTTP_X_API_KEY'] ?? '';
    if (!is_string($id) || !in_array($id, devices(), true) || !is_string($key)) {
        respond(401, ['ok'=>false, 'error'=>'Onbekend apparaat']);
    }
    $expected = cfg()['api_keys'][$id] ?? '';
    if (!is_string($expected) || !preg_match('/^[0-9a-f]{64}$/D', $expected) || !hash_equals($expected, $key)) {
        respond(401, ['ok'=>false, 'error'=>'Verkeerde API-sleutel']);
    }
    $values = [];
    foreach (['temperature'=>[-55,125], 'light'=>[0,200000], 'eco2'=>[400,65000]] as $field=>$range) {
        $raw = $_POST[$field] ?? null;
        if (!is_string($raw)) respond(422, ['ok'=>false, 'error'=>'Ontbrekend veld: '.$field]);
        if ($raw === '') { $values[$field] = null; continue; }
        $v = filter_var($raw, FILTER_VALIDATE_FLOAT);
        if ($v === false || !is_finite($v) || $v < $range[0] || $v > $range[1] || ($field === 'eco2' && floor($v)!=$v)) {
            respond(422, ['ok'=>false, 'error'=>'Ongeldige waarde: '.$field]);
        }
        $values[$field] = $field === 'eco2' ? (int)$v : $v;
    }
    $test = $_POST['is_test'] ?? null;
    if ($test !== null && !in_array($test, ['0','1'], true)) respond(422, ['ok'=>false, 'error'=>'Ongeldige is_test']);
    $ens = $_POST['ens_status'] ?? '';
    if ($ens !== '' && !in_array($ens, ['0','1','2','3'], true)) respond(422, ['ok'=>false, 'error'=>'Ongeldige ens_status']);
    if ($ens === '3') $values['eco2'] = null;
    $sample = $_POST['sample_id'] ?? null;
    if ($sample !== null && (!is_string($sample) || !preg_match('/^[a-zA-Z0-9_-]{1,80}$/D', $sample))) {
        respond(422, ['ok'=>false, 'error'=>'Ongeldig sample_id']);
    }
    $pdo = db();
    $pdo->exec('BEGIN IMMEDIATE');
    try {
        if ($sample !== null) {
            $check = $pdo->prepare('SELECT id FROM huis_metingen_v2 WHERE device_id=? AND sample_id=?');
            $check->execute([$id,$sample]);
            $existing = $check->fetchColumn();
            if ($existing !== false) {
                $pdo->exec('COMMIT');
                respond(200, ['ok'=>true,'duplicate'=>true,'device_id'=>$id,'sample_id'=>$sample,'id'=>(int)$existing]);
            }
        }
        $last = $pdo->prepare('SELECT MAX(received_at) FROM huis_metingen_v2 WHERE device_id=?');
        $last->execute([$id]);
        $previous = $last->fetchColumn();
        if ($previous !== null && $previous !== false && time() - (int)$previous < 10) {
            $pdo->exec('ROLLBACK');
            header('Retry-After: 10');
            respond(429, ['ok'=>false,'error'=>'Te snel na de vorige upload']);
        }
        $insert = $pdo->prepare('INSERT INTO huis_metingen_v2 (device_id,temperatuur,licht,eco2,ens_status,is_test,sample_id,received_at) VALUES (?,?,?,?,?,?,?,?)');
        $insert->execute([$id,$values['temperature'],$values['light'],$values['eco2'],$ens===''?null:(int)$ens,$test===null?null:(int)$test,$sample,time()]);
        $newId = (int)$pdo->lastInsertId();
        $pdo->exec('COMMIT');
    } catch (Throwable $e) {
        if ($pdo->inTransaction()) $pdo->exec('ROLLBACK');
        throw $e;
    }
    respond(201, ['ok'=>true,'device_id'=>$id,'sample_id'=>$sample,'id'=>$newId]);
} catch(Throwable $e) {
    error_log('Sensorstation API: '.$e->getMessage());
    respond(500, ['ok'=>false, 'error'=>'Serverfout bij opslaan']);
}
