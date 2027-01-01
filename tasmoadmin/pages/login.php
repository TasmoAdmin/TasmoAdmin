<?php

use TasmoAdmin\Authentication\AuthenticationManager;
use TasmoAdmin\Helper\LoginHelper;
use TasmoAdmin\Helper\RequestHelper;

$msg = false;
$title = __('LOGIN', 'PAGE_TITLES');
$page = 'login';
$auth = $container->get(AuthenticationManager::class);

if (!$auth->isLoginEnabled()) {
    header('Location: '._BASEURL_, true, 302);

    exit;
}

$loginHelper = new LoginHelper($Config);
$register = $loginHelper->needsRegistration();

if (!empty($_POST)) {
    if (!RequestHelper::hasValidCsrfToken($request)) {
        $msg = __('INVALID_CSRF_TOKEN', 'LOGIN');
    } else {
        $verified = false;
        if (isset($_REQUEST['register']) && $register) {
            $loginHelper->register($_REQUEST['username'], $_REQUEST['password']);
            $verified = true;
        } elseif (isset($_REQUEST['login'])) {
            $verified = $loginHelper->authenticate($_REQUEST['username'], $_REQUEST['password']);
            if (!$verified) {
                $msg = __('LOGIN_INCORRECT', 'LOGIN');
            }
        }

        if ($verified) {
            $auth->logIn();
            header('Location: '._BASEURL_.$Config->read('homepage'), true, 302);

            exit;
        }
    }
}

?>


<div class="container-fluid" id='content'>
	<div id='content-holder'>
		<div class="row mx-0">
			<div class="col col-md-12">
				<h2 class="text-center text-white mb-4"><?php echo $title; ?></h2>
				<div class="row">
					<div class="col col-md-6 mx-auto">
						<span class="anchor" id="formLogin"></span>
						<?php if (isset($msg) && '' != $msg) { ?>
							<div class="alert alert-danger alert-dismissible fade show mb-5"
								 data-bs-dismiss="alert"
								 role="alert"
							>
								<?php echo $msg; ?>
								<button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
							</div>
						<?php } ?>
						<!-- form card login -->
						<div class="card rounded-0 bg-dark text-white">
							<div class="card-body">
								<form class="form" name='loginform' method='POST'>
									<?php echo RequestHelper::csrfTokenField(); ?>
									<div class="form-group col mb-3">
										<label for="username" class="form-label"><?php echo __('LOGIN_USERNAME_PLACEHOLDER', 'LOGIN'); ?></label>
										<input type="text"
											   autofocus="autofocus"
											   class="form-control form-control-lg rounded-0"
											   name="username"
											   id="username"
											   placeholder='<?php echo __('LOGIN_USERNAME_PLACEHOLDER', 'LOGIN'); ?>'
											   required=""
										>
									</div>
									<div class="form-group col mb-4">
										<label for="password" class="form-label"><?php echo __('LOGIN_PASSWORD_PLACEHOLDER', 'LOGIN'); ?></label>
										<input type="password"
											   class="form-control form-control-lg rounded-0"
											   id="password"
											   name="password"
											   required=""
											   placeholder='<?php echo __('LOGIN_PASSWORD_PLACEHOLDER', 'LOGIN'); ?>'
										>
									</div>
									<div class='col col-12'>
										<button type='submit'
												name='<?php echo $register ? 'register' : 'login'; ?>'
												class='btn btn-success btn-lg float-end'
										>
											<?php echo $register
                                                ? __('BTN_REGISTER', 'LOGIN')
                                                : __(
                                                    'BTN_LOGIN',
                                                    'LOGIN'
                                                ); ?>
										</button>
									</div>
								</form>
							</div>
							<!--/card-block-->
						</div>
						<!-- /form card login -->

					</div>


				</div>
				<!--/row-->

			</div>
			<!--/col-->
		</div>
		<!--/row-->
	</div>
</div>
<!--/container-->
