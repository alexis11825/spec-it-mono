'use strict';

customElements.define('compodoc-menu', class extends HTMLElement {
    constructor() {
        super();
        this.isNormalMode = this.getAttribute('mode') === 'normal';
    }

    connectedCallback() {
        this.render(this.isNormalMode);
    }

    render(isNormalMode) {
        let tp = lithtml.html(`
        <nav>
            <ul class="list">
                <li class="title">
                    <a href="index.html" data-type="index-link">spec-it-mono documentation</a>
                </li>

                <li class="divider"></li>
                ${ isNormalMode ? `<div id="book-search-input" role="search"><input type="text" placeholder="Type to search"></div>` : '' }
                <li class="chapter">
                    <a data-type="chapter-link" href="index.html"><span class="icon ion-ios-home"></span>Getting started</a>
                    <ul class="links">
                                <li class="link">
                                    <a href="overview.html" data-type="chapter-link">
                                        <span class="icon ion-ios-keypad"></span>Overview
                                    </a>
                                </li>

                            <li class="link">
                                <a href="index.html" data-type="chapter-link">
                                    <span class="icon ion-ios-paper"></span>
                                        README
                                </a>
                            </li>
                                <li class="link">
                                    <a href="dependencies.html" data-type="chapter-link">
                                        <span class="icon ion-ios-list"></span>Dependencies
                                    </a>
                                </li>
                                <li class="link">
                                    <a href="properties.html" data-type="chapter-link">
                                        <span class="icon ion-ios-apps"></span>Properties
                                    </a>
                                </li>

                    </ul>
                </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#components-links"' :
                            'data-bs-target="#xs-components-links"' }>
                            <span class="icon ion-md-cog"></span>
                            <span>Components</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="components-links"' : 'id="xs-components-links"' }>
                            <li class="link">
                                <a href="components/App.html" data-type="entity-link" >App</a>
                            </li>
                            <li class="link">
                                <a href="components/DashboardCardsComponent.html" data-type="entity-link" >DashboardCardsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/DashboardComponent.html" data-type="entity-link" >DashboardComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/EmailTemplateManagementComponent.html" data-type="entity-link" >EmailTemplateManagementComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/FooterComponent.html" data-type="entity-link" >FooterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ForgotPasswordComponent.html" data-type="entity-link" >ForgotPasswordComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LoaderComponent.html" data-type="entity-link" >LoaderComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LoginComponent.html" data-type="entity-link" >LoginComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/LogoutComponent.html" data-type="entity-link" >LogoutComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/NavbarComponent.html" data-type="entity-link" >NavbarComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PasswordChangeComponent.html" data-type="entity-link" >PasswordChangeComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PasswordResetComponent.html" data-type="entity-link" >PasswordResetComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/PermissionManagementComponent.html" data-type="entity-link" >PermissionManagementComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RegisterComponent.html" data-type="entity-link" >RegisterComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ResetPasswordComponent.html" data-type="entity-link" >ResetPasswordComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RoleAssignmentComponent.html" data-type="entity-link" >RoleAssignmentComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RoleCreateComponent.html" data-type="entity-link" >RoleCreateComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RoleDetailsComponent.html" data-type="entity-link" >RoleDetailsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RoleDetailsViewComponent.html" data-type="entity-link" >RoleDetailsViewComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/RoleManagementComponent.html" data-type="entity-link" >RoleManagementComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SessionManagementComponent.html" data-type="entity-link" >SessionManagementComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/SettingsComponent.html" data-type="entity-link" >SettingsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/StatsComponent.html" data-type="entity-link" >StatsComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ThemeDebugComponent.html" data-type="entity-link" >ThemeDebugComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ThemeDebugFullComponent.html" data-type="entity-link" >ThemeDebugFullComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ThemeToggleComponent.html" data-type="entity-link" >ThemeToggleComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ThemeToggleDebugComponent.html" data-type="entity-link" >ThemeToggleDebugComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ThemeToggleTestComponent.html" data-type="entity-link" >ThemeToggleTestComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/ToastrComponent.html" data-type="entity-link" >ToastrComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/TokenRefreshComponent.html" data-type="entity-link" >TokenRefreshComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserCreateComponent.html" data-type="entity-link" >UserCreateComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserEditComponent.html" data-type="entity-link" >UserEditComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserListComponent.html" data-type="entity-link" >UserListComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserManagementComponent.html" data-type="entity-link" >UserManagementComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserProfileComponent.html" data-type="entity-link" >UserProfileComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserProfileEditComponent.html" data-type="entity-link" >UserProfileEditComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserProfileViewComponent.html" data-type="entity-link" >UserProfileViewComponent</a>
                            </li>
                            <li class="link">
                                <a href="components/UserStatusToggleComponent.html" data-type="entity-link" >UserStatusToggleComponent</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#injectables-links"' :
                                'data-bs-target="#xs-injectables-links"' }>
                                <span class="icon ion-md-arrow-round-down"></span>
                                <span>Injectables</span>
                                <span class="icon ion-ios-arrow-down"></span>
                            </div>
                            <ul class="links collapse " ${ isNormalMode ? 'id="injectables-links"' : 'id="xs-injectables-links"' }>
                                <li class="link">
                                    <a href="injectables/DashboardService.html" data-type="entity-link" >DashboardService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ErrorHandlerService.html" data-type="entity-link" >ErrorHandlerService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ForgotPasswordService.html" data-type="entity-link" >ForgotPasswordService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/LoginService.html" data-type="entity-link" >LoginService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/PasswordChangeService.html" data-type="entity-link" >PasswordChangeService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RegisterService.html" data-type="entity-link" >RegisterService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ResetPasswordService.html" data-type="entity-link" >ResetPasswordService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RoleAssignmentService.html" data-type="entity-link" >RoleAssignmentService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/RoleDetailService.html" data-type="entity-link" >RoleDetailService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/ThemeService.html" data-type="entity-link" >ThemeService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/TokenRefreshService.html" data-type="entity-link" >TokenRefreshService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UserDeleteService.html" data-type="entity-link" >UserDeleteService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UserProfileService.html" data-type="entity-link" >UserProfileService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UserSettingsService.html" data-type="entity-link" >UserSettingsService</a>
                                </li>
                                <li class="link">
                                    <a href="injectables/UserStatusService.html" data-type="entity-link" >UserStatusService</a>
                                </li>
                            </ul>
                        </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#guards-links"' :
                            'data-bs-target="#xs-guards-links"' }>
                            <span class="icon ion-ios-lock"></span>
                            <span>Guards</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="guards-links"' : 'id="xs-guards-links"' }>
                            <li class="link">
                                <a href="guards/AuthGuard.html" data-type="entity-link" >AuthGuard</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#interfaces-links"' :
                            'data-bs-target="#xs-interfaces-links"' }>
                            <span class="icon ion-md-information-circle-outline"></span>
                            <span>Interfaces</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? ' id="interfaces-links"' : 'id="xs-interfaces-links"' }>
                            <li class="link">
                                <a href="interfaces/ActivityLog.html" data-type="entity-link" >ActivityLog</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ApiResponse.html" data-type="entity-link" >ApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CardItem.html" data-type="entity-link" >CardItem</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ChangePasswordRequest.html" data-type="entity-link" >ChangePasswordRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CreateEmailTemplateRequest.html" data-type="entity-link" >CreateEmailTemplateRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CreatePermissionRequest.html" data-type="entity-link" >CreatePermissionRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CreateRoleRequest.html" data-type="entity-link" >CreateRoleRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/CreateUserRequest.html" data-type="entity-link" >CreateUserRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DashboardData.html" data-type="entity-link" >DashboardData</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/DashboardStats.html" data-type="entity-link" >DashboardStats</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailTemplate.html" data-type="entity-link" >EmailTemplate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailTemplate-1.html" data-type="entity-link" >EmailTemplate</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailTemplateApiResponse.html" data-type="entity-link" >EmailTemplateApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/EmailTemplateApiResponse-1.html" data-type="entity-link" >EmailTemplateApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ExtendSessionRequest.html" data-type="entity-link" >ExtendSessionRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ForgotPasswordRequest.html" data-type="entity-link" >ForgotPasswordRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoginRequest.html" data-type="entity-link" >LoginRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/LoginResponse.html" data-type="entity-link" >LoginResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Notification.html" data-type="entity-link" >Notification</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PasswordResetToken.html" data-type="entity-link" >PasswordResetToken</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Permission.html" data-type="entity-link" >Permission</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Permission-1.html" data-type="entity-link" >Permission</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Permission-2.html" data-type="entity-link" >Permission</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Permission-3.html" data-type="entity-link" >Permission</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PermissionApiResponse.html" data-type="entity-link" >PermissionApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/PermissionApiResponse-1.html" data-type="entity-link" >PermissionApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RegisterRequest.html" data-type="entity-link" >RegisterRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RegisterResponse.html" data-type="entity-link" >RegisterResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ResetPasswordRequest.html" data-type="entity-link" >ResetPasswordRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Role.html" data-type="entity-link" >Role</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Role-1.html" data-type="entity-link" >Role</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Role-2.html" data-type="entity-link" >Role</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Role-3.html" data-type="entity-link" >Role</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Role-4.html" data-type="entity-link" >Role</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/RoleApiResponse.html" data-type="entity-link" >RoleApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Session.html" data-type="entity-link" >Session</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Session-1.html" data-type="entity-link" >Session</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/SessionApiResponse.html" data-type="entity-link" >SessionApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/ThemeUpdateResponse.html" data-type="entity-link" >ThemeUpdateResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/Toast.html" data-type="entity-link" >Toast</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/TokenRefreshResponse.html" data-type="entity-link" >TokenRefreshResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdateEmailTemplateRequest.html" data-type="entity-link" >UpdateEmailTemplateRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdatePermissionRequest.html" data-type="entity-link" >UpdatePermissionRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdateProfileRequest.html" data-type="entity-link" >UpdateProfileRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdateRoleRequest.html" data-type="entity-link" >UpdateRoleRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UpdateUserRequest.html" data-type="entity-link" >UpdateUserRequest</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/User.html" data-type="entity-link" >User</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/User-1.html" data-type="entity-link" >User</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/User-2.html" data-type="entity-link" >User</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/User-3.html" data-type="entity-link" >User</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserApiResponse.html" data-type="entity-link" >UserApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserApiResponse-1.html" data-type="entity-link" >UserApiResponse</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserProfile.html" data-type="entity-link" >UserProfile</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserProfile-1.html" data-type="entity-link" >UserProfile</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserProfile-2.html" data-type="entity-link" >UserProfile</a>
                            </li>
                            <li class="link">
                                <a href="interfaces/UserSettings.html" data-type="entity-link" >UserSettings</a>
                            </li>
                        </ul>
                    </li>
                    <li class="chapter">
                        <div class="simple menu-toggler" data-bs-toggle="collapse" ${ isNormalMode ? 'data-bs-target="#miscellaneous-links"'
                            : 'data-bs-target="#xs-miscellaneous-links"' }>
                            <span class="icon ion-ios-cube"></span>
                            <span>Miscellaneous</span>
                            <span class="icon ion-ios-arrow-down"></span>
                        </div>
                        <ul class="links collapse " ${ isNormalMode ? 'id="miscellaneous-links"' : 'id="xs-miscellaneous-links"' }>
                            <li class="link">
                                <a href="miscellaneous/typealiases.html" data-type="entity-link">Type aliases</a>
                            </li>
                            <li class="link">
                                <a href="miscellaneous/variables.html" data-type="entity-link">Variables</a>
                            </li>
                        </ul>
                    </li>
                        <li class="chapter">
                            <a data-type="chapter-link" href="routes.html"><span class="icon ion-ios-git-branch"></span>Routes</a>
                        </li>
                    <li class="chapter">
                        <a data-type="chapter-link" href="coverage.html"><span class="icon ion-ios-stats"></span>Documentation coverage</a>
                    </li>
                    <li class="divider"></li>
                    <li class="copyright">
                        Documentation generated using <a href="https://compodoc.app/" target="_blank" rel="noopener noreferrer">
                            <img data-src="images/compodoc-vectorise-inverted.png" class="img-responsive" data-type="compodoc-logo">
                        </a>
                    </li>
            </ul>
        </nav>
        `);
        this.innerHTML = tp.strings;
    }
});