<section class="led" id="led" data-csrf="<?=esc($_SESSION['csrf'])?>">
<div class="led-kop"><div><div class="eyebrow">LEDSTRIP</div><h2>Kleur van de ledstrip</h2></div>
<div class="led-doel" role="radiogroup" aria-label="Welke ledstrip">
<label><input type="radio" name="leddoel" value="beide" checked><span>Beide huizen</span></label>
<?php foreach(devices() as $id): ?><label><input type="radio" name="leddoel" value="<?=esc($id)?>"><span><?=esc(cfg()['house_names'][$id] ?? $id)?></span></label>
<?php endforeach; ?></div></div>
<label class="led-schakel"><input type="checkbox" id="ledAan" role="switch"><span class="led-knop" aria-hidden="true"></span><span>Zelf de kleur kiezen</span></label>
<div class="led-kleur" id="ledKleur"><label for="ledTint">Kleur</label><input type="range" id="ledTint" min="0" max="359" step="1" value="200" disabled></div>
<ul class="led-huizen">
<?php foreach(devices() as $i=>$id): ?><li data-id="<?=esc($id)?>"><svg class="led-stip" viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="9" fill="#304357"/></svg><strong><?=esc(cfg()['house_names'][$id] ?? $id)?></strong><span class="led-tekst">Laden ...</span></li>
<?php endforeach; ?></ul>
<p class="led-uitleg">Staat de knop uit, dan toont de ledstrip de luchtkwaliteit: <b class="g">groen</b> is goed (onder 800 ppm), <b class="o">oranje</b> is middelmatig (800 tot 1200 ppm) en <b class="r">rood</b> is slecht (boven 1200 ppm). De sterkte volgt altijd het licht in de kamer: feller als het licht is, zachter als het donker is.</p>
<div class="alert" id="ledFout" role="alert" hidden></div>
</section>
