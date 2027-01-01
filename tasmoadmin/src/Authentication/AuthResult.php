<?php

declare(strict_types=1);

namespace TasmoAdmin\Authentication;

final readonly class AuthResult
{
    /** Signed in through the login form. */
    public const METHOD_SESSION = 'session';

    /** Authentication is switched off, by config or NO_AUTH. */
    public const METHOD_NONE = 'none';

    public function __construct(
        public bool $authenticated,
        public ?string $method = null,
        public ?string $user = null,
    ) {}
}
