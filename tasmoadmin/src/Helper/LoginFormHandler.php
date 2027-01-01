<?php

declare(strict_types=1);

namespace TasmoAdmin\Helper;

use Symfony\Component\HttpFoundation\Request;
use TasmoAdmin\Authentication\AuthenticationManager;
use TasmoAdmin\Config;

final class LoginFormResult
{
    public function __construct(
        public readonly bool $success,
        public readonly bool $shouldRedirect,
        public readonly ?string $errorMessage = null,
    ) {}

    public static function csrfError(): self
    {
        return new self(false, false, 'Invalid CSRF token');
    }

    public static function authError(): self
    {
        return new self(false, false, __('LOGIN_INCORRECT', 'LOGIN'));
    }

    public static function registered(): self
    {
        return new self(true, true);
    }

    public static function loggedIn(): self
    {
        return new self(true, true);
    }

    public static function noAction(): self
    {
        return new self(false, false);
    }
}

final class LoginFormHandler
{
    public function __construct(
        private readonly Config $config,
        private readonly LoginHelper $loginHelper,
        private readonly AuthenticationManager $auth,
    ) {}

    public function handle(Request $request, bool $needsRegistration): LoginFormResult
    {
        if (empty($request->request->all())) {
            return LoginFormResult::noAction();
        }

        if (!RequestHelper::hasValidCsrfToken($request)) {
            return LoginFormResult::csrfError();
        }

        $username = (string) ($request->request->get('username') ?? '');
        $password = (string) ($request->request->get('password') ?? '');

        // Registration
        if ($request->request->has('register') && $needsRegistration) {
            if (!$this->loginHelper->isValidUsername($username)) {
                return new LoginFormResult(false, false, __('LOGIN_USERNAME_INVALID_CHARS', 'LOGIN'));
            }
            $this->loginHelper->register($username, $password);
            return LoginFormResult::registered();
        }

        // Login
        if ($request->request->has('login')) {
            if ($this->loginHelper->authenticate($username, $password)) {
                return LoginFormResult::loggedIn();
            }
            return LoginFormResult::authError();
        }

        return LoginFormResult::noAction();
    }
}
