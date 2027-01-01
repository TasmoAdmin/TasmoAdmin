<?php

namespace TasmoAdmin\Helper;

use TasmoAdmin\Config;

class LoginHelper
{
    private Config $config;

    public function __construct(Config $config)
    {
        $this->config = $config;
    }

    public function needsRegistration(): bool
    {
        return '' === $this->config->read('username') || '' === $this->config->read('password');
    }

    /** Check if username contains only safe characters (alphanumeric, dash, underscore). */
    public function isValidUsername(string $username): bool
    {
        return (bool) preg_match('/^[a-zA-Z0-9_-]+$/', $username);
    }

    public function authenticate(string $username, string $password): bool
    {
        return $this->config->read('username') === $username
            && $this->verifyPassword($password, (string) $this->config->read('password'));
    }

    public function register(string $username, string $password): void
    {
        $this->config->write('username', $username);
        $this->config->write('password', self::hashPassword($password));
    }

    public static function hashPassword(string $password): string
    {
        return password_hash($password, PASSWORD_DEFAULT);
    }

    private function verifyPassword(string $password, string $storedPassword): bool
    {
        // update hashing
        if (!str_starts_with($storedPassword, '$2y$')) {
            if ($storedPassword !== md5($password)) {
                return false;
            }

            $upgradedPassword = self::hashPassword($password);

            $this->config->write('password', $upgradedPassword);

            return true;
        }

        return password_verify($password, $storedPassword);
    }
}
