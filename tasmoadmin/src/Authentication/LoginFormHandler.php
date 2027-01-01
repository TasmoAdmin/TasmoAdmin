<?php

declare(strict_types=1);

namespace TasmoAdmin\Authentication;

use TasmoAdmin\Helper\LoginHelper;

final readonly class LoginFormHandler
{
    public function __construct(
        private LoginHelper $loginHelper,
        private AuthenticationManager $auth,
    ) {}

    /**
     * Registers or verifies the submitted user and signs them in on success.
     *
     * @param array<array-key, mixed> $input submitted form fields
     */
    public function handle(array $input): LoginOutcome
    {
        $username = $input['username'] ?? null;
        $password = $input['password'] ?? null;
        if (!is_string($username) || !is_string($password)) {
            return LoginOutcome::Ignored;
        }

        $outcome = match (true) {
            isset($input['register']) && $this->loginHelper->needsRegistration() => $this->register($username, $password),
            isset($input['login']) => $this->login($username, $password),
            default => LoginOutcome::Ignored,
        };

        if (LoginOutcome::Success === $outcome) {
            $this->auth->logIn();
        }

        return $outcome;
    }

    private function register(string $username, string $password): LoginOutcome
    {
        if (!$this->loginHelper->isValidUsername($username)) {
            return LoginOutcome::InvalidUsername;
        }

        // The form marks the field required; never store an empty password from a crafted request.
        if ('' === $password) {
            return LoginOutcome::Ignored;
        }

        $this->loginHelper->register($username, $password);

        return LoginOutcome::Success;
    }

    private function login(string $username, string $password): LoginOutcome
    {
        return $this->loginHelper->authenticate($username, $password)
            ? LoginOutcome::Success
            : LoginOutcome::IncorrectCredentials;
    }
}
