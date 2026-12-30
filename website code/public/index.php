<?php
require_once __DIR__ . '/../private/app.php';
security_headers();
$error = '';
$setup = '';
$ok = false;
try {
    $viewKey = secret('dashboard_key');
    session_start_safe();
    if (($_SERVER['REQUEST_METHOD'] ?? '') === 'POST') {
        if (is_string($_POST['csrf'] ?? null) && hash_equals($_SESSION['csrf'],$_POST['csrf']) && is_string($_POST['access_code'] ?? null) && hash_equals($viewKey,trim($_POST['access_code']))) {
            session_regenerate_id(true);
            $_SESSION['auth'] = hash('sha256',$viewKey);
            $_SESSION['expires'] = time()+43200;
            header('Location: index.php',true,303); exit;
        }
        usleep(200000);
        $error = 'Onjuiste dashboardcode.';
    }
    $ok = logged_in();
} catch (Throwable $e) {
    error_log('Sensorstation login: '.$e->getMessage());
    $setup = 'Vul eerst de dashboard_key in private/config.php in (64 hextekens).';
}
?><!doctype html>
<html lang="nl">
<head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow"><title>Sensorstation | Twee huizen</title>
<link rel="stylesheet" href="style.css?v=2">
<link rel="stylesheet" href="led.css?v=1">
<?php if($ok): ?><script defer src="dashboard.js?v=3"></script><script defer src="led.js?v=1"></script><?php endif; ?>
</head>
<body>
<div class="app">
<header class="top"><a class="logo" href="index.php"><span class="emblem">S</span> Sensorstation</a>
<?php if($ok): ?><form action="logout.php" method="post"><input type="hidden" name="csrf" value="<?=esc($_SESSION['csrf'])?>"><button type="submit">Uitloggen</button></form><?php endif; ?></header>
<?php if(!$ok): ?>
<main class="login"><div class="eyebrow">PRIVE DASHBOARD</div><h1>Je twee huizen.<br>Een overzicht.</h1>
<p>Log in met je aparte dashboard key om de metingen te bekijken.</p>
<?php if($setup): ?><div class="alert"><?=esc($setup)?></div><?php else: ?>
<form method="post" class="loginform"><input type="hidden" name="csrf" value="<?=esc($_SESSION['csrf'])?>">
<label for="access">Dashboard key</label><input id="access" name="access_code" type="password" autocomplete="current-password" required>
<?php if($error): ?><p class="alert"><?=esc($error)?></p><?php endif; ?><button class="primary" type="submit">Dashboard openen</button></form>
<?php endif; ?></main>
<?php else: ?>
<main>
<section class="hero"><div><div class="eyebrow">LIVE SENSORSTATION</div><h1>Beide huizen in beeld.</h1><p>Temperatuur, lichtsterkte en eCO₂ van twee ESP32's.</p></div><div class="count"><strong id="onlineCount">0 / 2</strong><span>huizen recent ontvangen</span></div></section>
<div class="alert" id="error" hidden></div>
<section class="houses">
<?php foreach(devices() as $i=>$id): $num=$i+1; ?>
<article class="house house-<?=$num?>"><div class="heading"><div><small>0<?=$num?> · <?=esc($id)?></small><h2><?=esc(cfg()['house_names'][$id] ?? $id)?></h2></div><span class="status" id="status<?=$num?>">Wachten</span></div>
<div class="values"><div><span>Temperatuur</span><strong id="temp<?=$num?>">--</strong><small>°C</small></div><div><span>Lichtsterkte</span><strong id="light<?=$num?>">--</strong><small>lux</small></div><div><span>eCO₂</span><strong id="eco<?=$num?>">--</strong><small>ppm</small></div></div>
<div id="quality<?=$num?>" class="quality">Nog geen gegevens ontvangen.</div><div class="last" id="last<?=$num?>">Laatste meting: --</div>
</article><?php endforeach; ?>
</section>
<?php require __DIR__ . '/../private/led_paneel.php'; ?>
<section class="graph-section"><div class="graph-heading"><div><div class="eyebrow">VERGELIJKING</div><h2>Metingen door de tijd</h2></div><div class="controls"><label>Periode <select id="hours"><option value="1">1 uur</option><option value="6">6 uur</option><option value="24">24 uur</option><option value="72">3 dagen</option><option value="168">7 dagen</option><option value="720" selected>30 dagen</option><option value="2160">3 maanden</option><option value="8760">1 jaar</option><option value="87600">Alles</option></select></label><label>Waarden <select id="kind"><option value="all">Alle</option><option value="real">Echt</option><option value="test">Test</option></select></label><a id="csv" href="export.php?hours=720&kind=all" class="button">Download CSV</a></div></div>
<div class="legend"><label><input type="checkbox" class="toggle" value="esp32-1" checked><span class="dot a"></span> Huis 1</label><label><input type="checkbox" class="toggle" value="esp32-2" checked><span class="dot b"></span> Huis 2</label></div>
<?php foreach([['temperature','Temperatuur','°C'],['light','Lichtsterkte','lux'],['eco2','Geschatte CO₂','ppm']] as $metric): ?>
<article class="graph"><div class="graph-title"><h3><?=esc($metric[1])?></h3><small><?=esc($metric[2])?></small></div><div class="stats" id="stats-<?=esc($metric[0])?>"></div><div class="plot"><svg id="graph-<?=esc($metric[0])?>" viewBox="0 0 800 290" tabindex="0" aria-label="Grafiek <?=esc($metric[1])?>, gebruik de pijltjes om waarden af te lezen" role="img"></svg><div class="tip" id="tip-<?=esc($metric[0])?>" hidden></div></div><div id="info-<?=esc($metric[0])?>" class="note">Wachten op gegevens ...</div></article>
<?php endforeach; ?>
<p class="footnote">eCO₂ van ENS160 is een geschatte CO₂-equivalentwaarde, geen rechtstreekse CO₂-meting. De status betreft de laatste ontvangst, niet de werking van elke sensor. De site ververst iedere 30 seconden.</p>
</section></main>
<?php endif; ?>
<footer>Sensorstation · Huis 1 + Huis 2 · <span id="updated">alwaysdata</span></footer>
</div>
</body></html>
