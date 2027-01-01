<?php

declare(strict_types=1);

namespace TasmoAdmin\Authentication;

enum LoginOutcome
{
    case Success;
    case InvalidUsername;
    case IncorrectCredentials;

    /** Not a usable login or registration submission. */
    case Ignored;

    /** Translation key in the LOGIN section, or null if there is nothing to tell the user. */
    public function messageKey(): ?string
    {
        return match ($this) {
            self::InvalidUsername => 'LOGIN_USERNAME_INVALID_CHARS',
            self::IncorrectCredentials => 'LOGIN_INCORRECT',
            self::Success, self::Ignored => null,
        };
    }
}
