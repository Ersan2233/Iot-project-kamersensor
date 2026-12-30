<?php
require_once __DIR__ . '/../private/app.php';
session_start_safe();
if (($_SERVER['REQUEST_METHOD'] ?? '') !== 'POST' || !is_string($_POST['csrf'] ?? null) || !hash_equals($_SESSION['csrf'],$_POST['csrf'])) {
    http_response_code(403); exit('Ongeldig verzoek');
}
$_SESSION = [];
session_destroy();
header('Location: index.php',true,303);
exit;
