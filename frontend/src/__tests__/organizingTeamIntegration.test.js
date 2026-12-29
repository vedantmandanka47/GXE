import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PUBLIC_PATHS } from '../lib/routeAccess';
import { organizingGroups, roleRemainder, formatRoleSegments } from '../data/organizingTeam';

const here = dirname(fileURLToPath(import.meta.url));
const heroSource = readFileSync(resolve(here, '../pages/HeroDashboard.jsx'), 'utf8');
const navSource = readFileSync(resolve(here, '../components/layout/Navigation.jsx'), 'utf8');
const sectionSource = readFileSync(resolve(here, '../components/sections/OrganizingTeamSection.jsx'), 'utf8');
const appSource = readFileSync(resolve(here, '../App.jsx'), 'utf8');
const brandLogoSource = readFileSync(resolve(here, '../components/common/BrandLogo.jsx'), 'utf8');
const userDashboardSource = readFileSync(resolve(here, '../pages/UserDashboard.jsx'), 'utf8');
const teamDashboardSource = readFileSync(resolve(here, '../pages/TeamDashboard.jsx'), 'utf8');
const orgTeamPageSource = readFileSync(resolve(here, '../pages/OrganizingTeamPage.jsx'), 'utf8');

describe('Organizing Team landing page integration', () => {
  it('places OrganizingTeamSection immediately after AboutSection and before Footer in HeroDashboard', () => {
    const aboutIndex = heroSource.indexOf('<AboutSection />');
    const teamSectionIndex = heroSource.indexOf('<OrganizingTeamSection />');
    const footerIndex = heroSource.indexOf('<Footer />');

    expect(aboutIndex).toBeGreaterThan(-1);
    expect(teamSectionIndex).toBeGreaterThan(-1);
    expect(footerIndex).toBeGreaterThan(-1);

    // Strict order: AboutSection -> OrganizingTeamSection -> Footer
    expect(aboutIndex).toBeLessThan(teamSectionIndex);
    expect(teamSectionIndex).toBeLessThan(footerIndex);

    // Ensure no other sections intervene between About and OrganizingTeam
    const intermediateCode = heroSource.slice(aboutIndex + '<AboutSection />'.length, teamSectionIndex);
    expect(intermediateCode.includes('<')).toBe(false);
  });

  it('OrganizingTeamSection contains stable id "organizing-team-section"', () => {
    expect(sectionSource).toContain('id="organizing-team-section"');
  });

  it('OrganizingTeamSection accounts for sticky header with scroll-mt', () => {
    expect(sectionSource).toMatch(/scroll-mt-\d+/);
  });

  it('OrganizingTeamSection includes a clear CTA button navigating to /organizing-team', () => {
    expect(sectionSource).toContain('href="/organizing-team"');
    expect(sectionSource).toContain('Meet the Organizing Team');
    // Ensure relative path is used rather than localhost
    expect(sectionSource).not.toContain('localhost');
  });

  it('HeroDashboard handles scrolling to section upon mounting without brittle fixed timeouts', () => {
    expect(heroSource).toContain('window.location.hash');
    expect(heroSource).toContain('scrollIntoView');
    // Should NOT use fixed arbitrary sleep or timeout for scroll
    expect(heroSource).not.toMatch(/setTimeout\([^)]+,\s*(500|1000|2000)\)/);
  });
});

describe('Navigation bar Organizing Team link', () => {
  it('includes ORGANIZING TEAM in navLinks with target #organizing-team-section', () => {
    expect(navSource).toContain("label: 'ORGANIZING TEAM'");
    expect(navSource).toContain("href: '#organizing-team-section'");
  });

  it('shows Personal Dashboard for authenticated homepage users and preserves logged-out actions', () => {
    expect(navSource).toContain('{isPublicRoot && user ? (');
    expect(navSource).toContain('<span>PERSONAL DASHBOARD</span>');
    expect(navSource).toContain("navigateTo('/dashboard')");
    expect(navSource).toContain('{!user && (');
    expect(navSource).toContain('<span>LOGIN</span>');
    expect(navSource).toContain('<span>REGISTER</span>');
    expect(navSource).toContain(') : isPublicRoot && user ? (');
  });

  it('does not link navbar directly to /organizing-team', () => {
    // Nav link href must point to section, not page route
    expect(navSource).not.toMatch(/navLinks[\s\S]*href:\s*['"]\/organizing-team['"]/);
  });

  it('handles cross-route navigation when clicked from another route', () => {
    expect(navSource).toContain("currentPath === '/'");
    expect(navSource).toContain('PopStateEvent');
  });

  it('closes mobile drawer upon selection', () => {
    expect(navSource).toContain('setMobileMenuOpen(false)');
  });
});

describe('Mobile header layout and logo protection', () => {
  it('hides Dashboard and Team buttons from mobile navigation bar', () => {
    // Both buttons in Navigation.jsx must be hidden on small screens and shown on sm/desktop
    const dashboardBtnMatch = navSource.match(/href="\/dashboard"[\s\S]*?className="([^"]+)"/);
    const teamBtnMatch = navSource.match(/href="\/team"[\s\S]*?className="([^"]+)"/);

    expect(dashboardBtnMatch).toBeTruthy();
    expect(teamBtnMatch).toBeTruthy();

    expect(dashboardBtnMatch[1]).toContain('hidden');
    expect(dashboardBtnMatch[1]).toMatch(/sm:inline-flex|md:inline-flex/);

    expect(teamBtnMatch[1]).toContain('hidden');
    expect(teamBtnMatch[1]).toMatch(/sm:inline-flex|md:inline-flex/);
  });

  it('preserves Dashboard and Team links in the mobile slide-down drawer', () => {
    const mobileDrawerBlock = navSource.slice(navSource.indexOf('{mobileMenuOpen && ('));
    expect(mobileDrawerBlock).toContain('href="/dashboard"');
    expect(mobileDrawerBlock).toContain('href="/team"');
    expect(mobileDrawerBlock).toContain('DASHBOARD');
    expect(mobileDrawerBlock).toContain('TEAM');
  });

  it('protects BrandLogo and separators from flex shrinking on mobile', () => {
    expect(brandLogoSource).toContain('shrink-0');
    expect(brandLogoSource).toContain('GCET-transparent.png');
    expect(brandLogoSource).toContain('Exxat-transparent.png');
    expect(brandLogoSource).toContain('CVMU-transparent.png');
    expect(brandLogoSource).toContain('×');
  });

  it('hides Team header button on small screens in UserDashboard', () => {
    const teamLink = userDashboardSource.match(/href="\/team"[\s\S]*?className="([^"]+)"/);
    expect(teamLink).toBeTruthy();
    expect(teamLink[1]).toContain('hidden');
    expect(teamLink[1]).toContain('sm:inline-flex');
  });

  it('hides Personal Dashboard header button on small screens in TeamDashboard', () => {
    const dashboardLink = teamDashboardSource.match(/href="\/dashboard"[\s\S]*?className="([^"]+)"/);
    expect(dashboardLink).toBeTruthy();
    expect(dashboardLink[1]).toContain('hidden');
    expect(dashboardLink[1]).toContain('sm:inline-flex');
  });
});

describe('Router registration for /organizing-team', () => {
  it('PUBLIC_PATHS includes /organizing-team', () => {
    expect(PUBLIC_PATHS).toContain('/organizing-team');
  });

  it('App.jsx renders OrganizingTeamPage on /organizing-team', () => {
    expect(appSource).toContain("normalizedPath === '/organizing-team'");
    expect(appSource).toContain('<OrganizingTeamPage />');
  });
});

describe('Organizing Team designation formatting rule', () => {
  it('splits comma-separated designation into lines with trailing commas on non-terminal segments', () => {
    const segments = formatRoleSegments('Professor & Head, Computer Engineering Department, GCET');
    expect(segments).toEqual([
      'Professor & Head,',
      'Computer Engineering Department,',
      'GCET',
    ]);
  });

  it('formats "President, CVM University, Chairman, Charutar Vidya Mandal" into four separate lines', () => {
    const segments = formatRoleSegments('President, CVM University, Chairman, Charutar Vidya Mandal');
    expect(segments).toEqual([
      'President,',
      'CVM University,',
      'Chairman,',
      'Charutar Vidya Mandal',
    ]);
    expect(segments.length).toBe(4);
  });

  it('formats "Professor, Department of Information Technology, GCET" into three separate lines', () => {
    const segments = formatRoleSegments('Professor, Department of Information Technology, GCET');
    expect(segments).toEqual([
      'Professor,',
      'Department of Information Technology,',
      'GCET',
    ]);
    expect(segments.length).toBe(3);
  });

  it('keeps designation on one line when it contains no comma', () => {
    const segments = formatRoleSegments('Core Team Member');
    expect(segments).toEqual(['Core Team Member']);
    expect(segments.length).toBe(1);
  });

  it('handles empty or missing input safely', () => {
    expect(formatRoleSegments('')).toEqual([]);
    expect(formatRoleSegments(null)).toEqual([]);
    expect(formatRoleSegments(undefined)).toEqual([]);
  });

  it('strips leading and trailing whitespace from every segment', () => {
    const segments = formatRoleSegments('  Vice President  ,   Charutar Vidya Mandal   ');
    expect(segments).toEqual(['Vice President,', 'Charutar Vidya Mandal']);
    segments.forEach((seg) => {
      expect(seg).not.toMatch(/^\s+/);
      expect(seg).not.toMatch(/\s+$/);
    });
  });

  it('handles full role strings with " · " prefix identically', () => {
    const segments = formatRoleSegments('Organizing Chair · Professor & Head, Computer Engineering Department, GCET');
    expect(segments).toEqual([
      'Professor & Head,',
      'Computer Engineering Department,',
      'GCET',
    ]);
  });

  it('validates that every member in organizingGroups has clean, well-formed segments', () => {
    let totalMembers = 0;
    organizingGroups.forEach((group) => {
      group.members.forEach((member) => {
        totalMembers++;
        const segments = formatRoleSegments(member.role);
        expect(segments.length).toBeGreaterThan(0);

        // Check each segment
        segments.forEach((seg, idx) => {
          // No leading whitespace
          expect(seg).not.toMatch(/^\s+/);
          // Non-last segments must end with comma
          if (idx < segments.length - 1) {
            expect(seg.endsWith(',')).toBe(true);
          } else {
            // Last segment must not have dangling trailing comma unless the raw data explicitly had one
            expect(seg.endsWith(',')).toBe(false);
          }
        });

        // Ensure member name is present and non-empty
        expect(member.name.trim().length).toBeGreaterThan(0);
      });
    });

    // Ensure all groups and members were checked (should be > 20 members)
    expect(totalMembers).toBeGreaterThan(20);
  });

  it('OrganizingTeamPage uses OrganizingMemberCard shared component with structured block lines', () => {
    expect(orgTeamPageSource).toContain('export function OrganizingMemberCard');
    expect(orgTeamPageSource).toContain('<OrganizingMemberCard');
    expect(orgTeamPageSource).toContain('className="block"');
    expect(orgTeamPageSource).toContain('formatRoleSegments');
  });

  it('centers designation text and styles it as secondary text beneath member name', () => {
    expect(orgTeamPageSource).toContain('text-accent-secondary/80');
    expect(orgTeamPageSource).toContain('font-mono');
    expect(orgTeamPageSource).toContain('text-center');
  });
});
