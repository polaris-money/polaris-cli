export type SocialLogin = "google" | "apple";

/**
 * Social logins offered on web and mobile, in display order. Each must also be
 * enabled in the Privy dashboard (User management → Authentication → Login
 * methods). Apple is off until custom Apple credentials are set up in Privy.
 */
export const SOCIAL_LOGINS: readonly SocialLogin[] = ["google"];
