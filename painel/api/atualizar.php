<?php

/* require '../config.php';

header('Content-Type: application/json');

$arquivo = '/painel/dados.json';

$url = "https://api.github.com/repos/$usuario/$repositorio/contents/$arquivo";

$ch = curl_init($url);

curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);

curl_setopt($ch, CURLOPT_HTTPHEADER, [
    "Authorization: Bearer $token",
    "Accept: application/vnd.github+json",
    "User-Agent: painel-pessoal"
]);

$resposta = curl_exec($ch);

curl_close($ch);

echo '<pre>';

echo $resposta; */

echo('SIS_DB_HOST: '. getenv('SIS_DB_HOST').'<br>');
echo('SIS_DB_PASS: '. getenv('SIS_DB_PASS').'<br>');
echo('SIS_DB_USER: '. getenv('SIS_DB_USER').'<br>');
echo('SIS_URLWEB: '. getenv('SIS_URLWEB').'<br>');


/* 
$dados = json_decode(file_get_contents('php://input'), true);

$novoSaldo = $dados['saldo'];

echo json_encode([
    'sucesso' => true,
    'saldo' => $novoSaldo
]); */