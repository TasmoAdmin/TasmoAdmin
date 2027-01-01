<?php

declare(strict_types=1);

namespace TasmoAdmin\Authentication;

use TasmoAdmin\Config;
use TasmoAdmin\Helper\EnvironmentHelper;
use TasmoAdmin\Helper\RequestHelper;

class AuthenticationManager
{
    private const SESSION_KEY = 'login';

    public function __construct(private readonly Config $config) {}

    public function isLoginEnabled(): bool
    {
        return '0' !== $this->config->read('login');
    }

    /** Decides who the current request is. The first matching source wins. */
    public function authenticate(): AuthResult
    {
        if ('1' === ($_SESSION[self::SESSION_KEY] ?? null)) {
            return new AuthResult(true, AuthResult::METHOD_SESSION, $this->config->read('username'));
        }

        if (!$this->isLoginEnabled() || EnvironmentHelper::isEnabled('NO_AUTH')) {
            return new AuthResult(true, AuthResult::METHOD_NONE);
        }

        return new AuthResult(false);
    }

    /** Call only after the user's identity has been verified. */
    public function logIn(): void
    {
        session_regenerate_id(true);
        // A token issued before sign-in must not stay valid afterwards.
        unset($_SESSION[RequestHelper::CSRF_TOKEN_FIELD]);
        $_SESSION[self::SESSION_KEY] = '1';
    }

    public function logOut(): void
    {
        session_unset();
        session_destroy();
    }
}
