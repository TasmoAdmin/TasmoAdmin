<?php

use TasmoAdmin\Authentication\AuthenticationManager;

$container->get(AuthenticationManager::class)->logOut();
if (isset($_COOKIE['MyConfig'])) {
    unset($_COOKIE['MyConfig']);
    setcookie('MyConfig', '', time() - 3600, '/'); // empty value and old timestamp
}

header('Location: '._BASEURL_.'login');

exit;
