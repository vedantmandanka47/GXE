import { eventName } from '../layout/EventFooter';
import PolicyReader, { PolicySection } from './PolicyReader';

export const TermsModal = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <PolicyReader title="Terms &amp; Conditions" onClose={onClose}>
      {/* Subheader Metadata */}
      <div className="space-y-1 text-sm text-neutral-300">
        <div>
          <span className="text-white font-semibold">Event Dates:</span> January 30 – January 31, 2027 (Tentative)
        </div>
        <div>
          <span className="text-white font-semibold">Organized by:</span> GCET &amp; Exxat
        </div>
      </div>

      {/* Section 1 */}
      <PolicySection title="1. Introduction">
        <p>
          These Terms &amp; Conditions ("Terms") govern participation in the <strong className="text-white">Exxat X GCET Hackathon</strong> ("the Event"), organized by GCET in partnership with Exxat ("the Organizers"). By registering for, or participating in, the Event, you ("Participant") agree to be bound by these Terms in full. If you do not agree with any part of these Terms, you should not register for or participate in the Event.
        </p>
      </PolicySection>

      {/* Section 2 */}
      <PolicySection title="2. Eligibility">
        <p className="text-neutral-300">2.1. Participation is open strictly to:</p>
        <ul className="list-disc pl-6 space-y-1 text-neutral-300">
          <li>3rd-year students</li>
          <li>4th-year students</li>
          <li>Recent graduates who have passed out within the last 1 year</li>
        </ul>
        <p className="text-neutral-400 text-sm pl-2">
          across Engineering, IT, and Computer Application degree programs.
        </p>
        <p>
          <strong className="text-white">2.2.</strong> Open to students from <strong className="text-white">all recognized colleges and universities</strong>. Participants advancing to the final round must be able to attend <strong className="text-white">in person</strong> at the GCET campus.
        </p>
        <p>
          <strong className="text-white">2.3. Team composition:</strong>
        </p>
        <ul className="list-disc pl-6 space-y-1">
          <li>Teams may consist of <strong className="text-white">1 to 6 members</strong>.</li>
          <li>Solo (individual) participation is permitted.</li>
        </ul>
        <p>
          <strong className="text-white">2.4.</strong> All participants must carry and present, upon request, a <strong className="text-white">valid college ID card or proof of graduation</strong>, along with a <strong className="text-white">valid government-issued photo ID</strong>, for verification at the venue.
        </p>
        <p>
          <strong className="text-white">2.5.</strong> The Organizers reserve the right to verify eligibility at any stage and to deny entry or disqualify any participant who does not meet the above criteria.
        </p>
      </PolicySection>

      {/* Section 3 */}
      <PolicySection title="3. Event Format &amp; Structure">
        <p>3.1. The Event is conducted in two rounds:</p>

        {/* Format Table */}
        <div className="text-sm leading-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-surface-2/80 text-sm text-neutral-200">
                <th className="py-3 pr-2">Round</th>
                <th className="py-3 pr-2">Format</th>
                <th className="py-3 pr-2">Description</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm text-neutral-300">
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Round 1 — Virtual Round</td>
                <td className="py-3 pr-2 text-white">Online</td>
                <td className="py-3 pr-2">Conducted entirely online via the Organizers' custom-built event portal. Participants submit a project abstract, problem approach, and technology stack.</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Round 2 — Final Hackathon</td>
                <td className="py-3 pr-2 text-white">Offline (In-person)</td>
                <td className="py-3 pr-2">A 24-hour on-site build sprint held at the GCET campus, Vallabh Vidyanagar, Anand, Gujarat.</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="pt-2">3.2. Indicative timeline (subject to change; latest dates on the official portal take precedence):</p>

        {/* Timeline Table */}
        <div className="text-sm leading-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-surface-2/80 text-sm text-neutral-200">
                <th className="py-3 pr-2">Milestone</th>
                <th className="py-3 pr-2">Date</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm text-neutral-300">
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Registration opens</td>
                <td className="py-3 pr-2 text-neutral-400">October 2, 2026</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Registration closes</td>
                <td className="py-3 pr-2 text-neutral-400">January 15, 2027 (11:59 PM)</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Round 1 — Virtual Round</td>
                <td className="py-3 pr-2 text-neutral-400">January 18–20, 2027</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Shortlist announcement</td>
                <td className="py-3 pr-2 text-neutral-400">January 22, 2027 (5:00 PM)</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Reporting &amp; Kickoff (on-campus)</td>
                <td className="py-3 pr-2 text-neutral-400">January 30, 2027 (9:00 AM)</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Mentoring rounds</td>
                <td className="py-3 pr-2 text-neutral-400">January 30, 2027 (evening)</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-sans text-neutral-200">Pitching &amp; Demo Day</td>
                <td className="py-3 pr-2 text-neutral-400">January 31, 2027 (11:00 AM)</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p className="text-neutral-400 text-sm">
          3.3. The Organizers reserve the right to modify the schedule, format, or venue at their sole discretion, with reasonable notice communicated via the registered email address and/or the official event portal.
        </p>
      </PolicySection>

      {/* Section 4 */}
      <PolicySection title="4. Registration &amp; Platform">
        <p>
          4.1. Registration, project submission, and evaluation tracking for the virtual phase are hosted exclusively on the Organizers' custom-designed event portal. Participants are responsible for ensuring the accuracy of the information submitted during registration.
        </p>
        <p>
          4.2. Registration is <strong className="text-white">free of charge</strong> for all eligible participants.
        </p>
        <p>
          4.3. The Organizers are not responsible for registration failures, delays, or data loss caused by internet connectivity issues, browser incompatibility, or third-party service outages on the Participant's end.
        </p>
        <p>
          4.4. Any attempt to register using false, incomplete, or misleading information may result in disqualification at any stage of the Event.
        </p>
      </PolicySection>

      {/* Section 5 */}
      <PolicySection title="5. Evaluation &amp; Selection">
        <p>
          5.1. Round 1 submissions are jointly evaluated by the organizing committee and Exxat, based on innovation, feasibility, technical approach, and quality of the proposed technology stack.
        </p>
        <p>
          5.2. Round 2 (Final Hackathon) is evaluated on code quality, UI/UX design, progress made during the hackathon window, quality of the working demo, and hiring/internship potential as assessed by Exxat.
        </p>
        <p>
          5.3. All judging decisions made by the Organizers and Exxat are <strong className="text-white">final and binding</strong>. No correspondence or appeals regarding shortlisting, scoring, or final results will be entertained.
        </p>
      </PolicySection>

      {/* Section 6 */}
      <PolicySection title="6. Prizes, Internship &amp; Placement Opportunities">
        <p>
          6.1. The Event offers a total prize pool of <strong className="text-white">₹1,00,000+</strong>, distributed at the sole discretion of the Organizers and Exxat based on final judging outcomes.
        </p>
        <p>
          6.2. Select high-performing participants may be offered internship and/or placement opportunities with Exxat. Any such offer is made solely at Exxat's discretion, is subject to Exxat's own hiring policies and processes, and is not guaranteed by mere participation or shortlisting in the Event.
        </p>
        <p>
          6.3. Prizes, internship offers, and any other benefits are non-transferable and cannot be exchanged for cash unless explicitly stated otherwise by the Organizers.
        </p>
      </PolicySection>

      {/* Section 7 */}
      <PolicySection title="7. Intellectual Property">
        <p>
          7.1. Participants <strong className="text-white">retain full intellectual property rights</strong> to the code, designs, and ideas they develop and submit during the Event.
        </p>
        <p>
          7.2. By participating, each Participant confirms that their submission is original work created during the Event timeline (or built substantially during it, per any base-code allowances announced separately) and does not infringe upon the intellectual property rights of any third party.
        </p>
        <p>
          7.3. Participants grant the Organizers and Exxat a limited, non-exclusive, royalty-free license to showcase, demo, photograph, and publicize submitted projects for promotional and archival purposes related to the Event.
        </p>
      </PolicySection>

      {/* Section 8 */}
      <PolicySection title="8. Code of Conduct">
        <p>8.1. All participants are expected to maintain the highest standards of integrity and professionalism throughout the Event.</p>
        <p>8.2. The following will result in <strong className="text-white">immediate disqualification and removal from the campus/event</strong>:</p>
        <ul className="list-disc pl-6 space-y-1 text-neutral-300">
          <li>Plagiarism or submission of non-original work</li>
          <li>Harassment, discrimination, or unethical conduct toward participants, mentors, judges, volunteers, or staff</li>
          <li>Any form of cheating, sabotage, or unauthorized collaboration outside a Participant's own team</li>
          <li>Violation of GCET campus rules and regulations during the on-site round</li>
        </ul>
        <p>8.3. All submitted work must be original and produced within the scope and rules of the Event.</p>
      </PolicySection>

      {/* Section 9 */}
      <PolicySection title="9. Right to Disqualify">
        <p>9.1. The Organizers and Exxat reserve the right, at their sole discretion, to disqualify any individual or team that:</p>
        <ul className="list-disc pl-6 space-y-1 text-neutral-300">
          <li>Fails to meet the eligibility criteria outlined in Section 2</li>
          <li>Misses stated deadlines without prior approval from the Organizers</li>
          <li>Violates the Code of Conduct outlined in Section 8</li>
          <li>Engages in any conduct deemed harmful to the integrity of the Event</li>
        </ul>
        <p>9.2. Disqualification decisions are final and not subject to appeal.</p>
      </PolicySection>

      {/* Section 10 */}
      <PolicySection id="data-usage-privacy" title="10. Data Usage &amp; Privacy">
        <p>
          10.1. Personal information collected during registration (including but not limited to name, contact details, and academic information) will be used for event administration, communication, and verification purposes.
        </p>
        <p>
          10.2. Participant details collected during registration will be <strong className="text-white">shared with Exxat</strong> for the purpose of evaluating internship and placement recruitment opportunities.
        </p>
        <p>
          10.3. By registering, Participants consent to this use and sharing of their data as described above. Participants should not submit information they are not comfortable sharing under these terms.
        </p>
      </PolicySection>

      {/* Section 11 */}
      <PolicySection title="11. Liability &amp; Disclaimers">
        <p>
          11.1. The Organizers will make reasonable efforts to ensure a safe and well-run Event but are not liable for any loss, injury, theft, or damage to personal property occurring during the Event, including travel to and from the venue.
        </p>
        <p>
          11.2. Participants attend and travel to the on-site round at their own risk. Participants are strongly advised to make their own arrangements for travel, accommodation, and personal safety unless otherwise stated by the Organizers.
        </p>
        <p>
          11.3. The Organizers are not liable for any technical issues, internet outages, or platform downtime affecting the virtual round that are outside their reasonable control.
        </p>
      </PolicySection>

      {/* Section 12 */}
      <PolicySection title="12. Amendments">
        <p>
          The Organizers reserve the right to amend, update, or modify these Terms at any time. Material changes will be communicated via the registered email address and/or posted on the official event website/portal. Continued participation in the Event after such changes constitutes acceptance of the revised Terms.
        </p>
      </PolicySection>

      {/* Section 13 */}
      <PolicySection title="13. Governing Law">
        <p>
          These Terms shall be governed by and construed in accordance with the laws of India, and any disputes arising out of or in connection with the Event shall be subject to the jurisdiction of the courts in Anand, Gujarat.
        </p>
      </PolicySection>

      {/* Section 14 */}
      <PolicySection title="14. Contact Us">
        <p>For questions regarding these Terms &amp; Conditions or the Event, please reach out to:</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-sm text-white">
              <span>OFFICIAL EMAIL</span>
            </div>
            <div className="text-white font-medium text-sm">
              <a href="mailto:hackathon@gcet.ac.in" className="inline-flex min-h-11 items-center text-accent-secondary underline">hackathon@gcet.ac.in</a>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center space-x-2 text-sm text-white">
              <span>STUDENT COORDINATORS</span>
            </div>
            <div className="text-sm text-neutral-300 space-y-0.5">
              <div>Meet Desai — +91 8160711609</div>
              <div>Vedant Mandanka — +91 9099904030</div>
              <div>Dhruvi Jaliya — +91 9824648326</div>
            </div>
          </div>
        </div>

        <div className="flex items-start space-x-2.5">
          <div className="text-sm text-neutral-300">
            <span className="font-semibold text-white">Venue / Correspondence Address:</span> G H Patel College of Engineering &amp; Technology, Bakrol Road, Vallabh Vidyanagar, Anand, Gujarat – 388120
          </div>
        </div>
      </PolicySection>

      {/* Closing acknowledgement &amp; Copyright */}
      <div className="pt-4 border-t border-white/10 space-y-2 text-center text-sm text-neutral-400">
        <p className="italic text-neutral-300">
          By registering for the Exxat X GCET Hackathon, you acknowledge that you have read, understood, and agreed to these Terms &amp; Conditions in full.
        </p>
        <p>{eventName} All rights reserved.</p>
      </div>

    </PolicyReader>
  );
};
