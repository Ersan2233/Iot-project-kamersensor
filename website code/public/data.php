<?php
require_once __DIR__ . '/../private/app.php';
try {
    require_login();
    [$hours,$kind,$filter] = options();
    $pdo = db();
    $now = time();
    $since = $now - $hours*3600;
    // Begin bij de eerste echte meting in de periode: geen lege grafiek ervoor.
    $q = $pdo->prepare("SELECT MIN(received_at) FROM huis_metingen_v2 WHERE received_at>=? AND received_at<=? AND (temperatuur IS NOT NULL OR licht IS NOT NULL OR eco2 IS NOT NULL) $filter");
    $q->execute([$since, $now]);
    $eerste = $q->fetchColumn();
    if ($eerste) $since = min(max($since, (int)$eerste - 60), $now - 600);
    elseif ($hours > 8760) $since = $now - 86400;
    // Gemiddelde per minuut, 5 min, kwartier, uur, 3 uur, dag of week: hoogstens ~400 punten.
    foreach ([60, 300, 900, 3600, 10800, 86400, 604800] as $bucket) if (($now - $since) / $bucket <= 400) break;
    $houses = [];
    foreach (devices() as $id) {
        $latest = $pdo->prepare('SELECT * FROM huis_metingen_v2 WHERE device_id=? ORDER BY received_at DESC,id DESC LIMIT 1');
        $latest->execute([$id]);
        $row = $latest->fetch() ?: null;
        $q = $pdo->prepare("SELECT CAST(received_at/$bucket AS INTEGER)*$bucket AS t, AVG(temperatuur) AS temperatuur, AVG(licht) AS licht, AVG(eco2) AS eco2, MIN(temperatuur) AS temperatuur_min, MAX(temperatuur) AS temperatuur_max, MIN(licht) AS licht_min, MAX(licht) AS licht_max, MIN(eco2) AS eco2_min, MAX(eco2) AS eco2_max, COUNT(*) AS aantal FROM huis_metingen_v2 WHERE device_id=? AND received_at>=? AND received_at<=? $filter GROUP BY CAST(received_at/$bucket AS INTEGER) ORDER BY t");
        $q->execute([$id,$since,$now]);
        $houses[] = [
            'id'=>$id,
            'name'=>cfg()['house_names'][$id] ?? $id,
            'latest'=>$row,
            'age_seconds'=>$row ? max(0,$now-(int)$row['received_at']) : null,
            'series'=>$q->fetchAll(),
        ];
    }
    respond(200, ['ok'=>true,'server_time'=>$now,'since'=>$since,'hours'=>$hours,'bucket_seconds'=>$bucket,'kind'=>$kind,'houses'=>$houses]);
} catch(Throwable $e) {
    error_log('Sensorstation data: '.$e->getMessage());
    respond(500, ['ok'=>false,'error'=>'Kon metingen niet laden. Controleer PDO_SQLITE en de database.']);
}
