<?php
require_once __DIR__ . '/../private/app.php';
try {
    require_login();
    [$hours,$kind,$filter] = options();
    $now = time();
    $q = db()->prepare("SELECT device_id,received_at,temperatuur,licht,eco2,ens_status,is_test FROM huis_metingen_v2 WHERE received_at>=? AND received_at<=? $filter ORDER BY received_at,id");
    $q->execute([$now-$hours*3600,$now]);
    security_headers();
    header('Content-Type: text/csv; charset=utf-8');
    header('Content-Disposition: attachment; filename="sensorstation.csv"');
    $fp = fopen('php://output','w');
    fputcsv($fp,['huis','tijd_utc','temperatuur_c','licht_lux','eco2_ppm','ens_status','test'], ';','"','');
    while ($row = $q->fetch()) {
        $row['received_at'] = gmdate('Y-m-d\TH:i:s\Z',(int)$row['received_at']);
        fputcsv($fp,array_values($row),';','"','');
    }
    fclose($fp);
} catch(Throwable $e) {
    error_log('Sensorstation CSV: '.$e->getMessage());
    respond(500,['ok'=>false,'error'=>'Export mislukt']);
}
