import { createFileRoute } from '@tanstack/react-router';

import logo from '@/assets/projects/site/logo.svg';
import melee_boxart from '@/assets/projects/site/melee-boxart.png';
import melee_menu from '@/assets/projects/site/melee-menu.png';
import { pageTitle } from '@/lib/site';

const project = { name: 'Site', year: '2025' };

export const Route = createFileRoute('/projects/site')({
    staticData: { project },
    head: () => ({ meta: [{ title: pageTitle(project.name) }] }),
    component: Site,
});

function Site() {
    return (
        <div className="flex flex-col justify-center text-left m-6 sm:m-12 space-y-8">
            <img src={logo} alt="site-logo" className="w-36 self-center" />
            <p>Thanks for being here.</p>
            <p>I started building this in late 2025 as a way to showcase my experience and replace my old portfolio site that was in need of an update.</p>
            <p>The design language of this site is partly inspired by Super Smash Bros. Melee, released for the Nintendo GameCube in 2001:</p>
            <div className="flex flex-row sm:h-72 justify-around gap-4 sm:mx-12">
                <img src={melee_boxart} alt="site-logo" className="min-w-0 flex-1 sm:flex-none object-contain" />
                <img src={melee_menu} alt="site-logo" className="min-w-0 flex-1 sm:flex-none object-contain" />
            </div>
            <p>I opted out of just hosting the site on a "hands-off" platform like Vercel or Netlify because I wanted to have full control over the deployment process.</p>
            <p>
                On the application side, this site is built with <b>TanStack Start</b>, <b>React (TypeScript)</b>, and <b>Tailwind CSS</b>. Every page is
                prerendered to static HTML at build time, so the server only has to serve files.
            </p>
            <div>
                It's hosted on an <b>Ubuntu VPS</b>, complete with:
                <ul className="list-disc pl-4 ml-4 mt-2">
                    <li>Unattended security updates</li>
                    <li>SSH hardening</li>
                    <li>Firewall rules</li>
                    <li>HTTP to HTTPS redirection</li>
                    <li>Automatic TLS certificate issuance and renewal</li>
                    <li>Deployment through GitHub Actions, with instant rollbacks</li>
                </ul>
            </div>
            <p>
                The server is defined as code. <b>OpenTofu</b> tracks the VPS itself at Hostinger, and an <b>Ansible</b> playbook configures everything
                running on it, from the firewall to the webserver. Both live in version control, so the whole setup is reviewable and reproducible.
            </p>
            <p>
                On the server, I use <b>Caddy</b> as the webserver. It serves the site, handles the HTTP to HTTPS redirection, and issues TLS certificates
                via ACME.
            </p>
            <p>
                Deploys are run from <b>GitHub Actions</b>: the workflow typechecks and builds the site, uploads it to the server as a new release, then
                switches over to it in one step. Rolling back is just pointing back to the previous release.
            </p>
            <a
                href="https://github.com/ricardocolom64/site" target="_blank" rel="noopener noreferrer"
                className="underline">
                Source available here.
            </a>
        </div>
    );
}
