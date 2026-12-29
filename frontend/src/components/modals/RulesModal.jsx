import { eventName } from '../layout/EventFooter';
import PolicyReader, { PolicySection } from './PolicyReader';

export const RulesModal = ({ isOpen, onClose }) => {
  if (!isOpen) return null;

  return (
    <PolicyReader title="Official Rules &amp; Regulations" onClose={onClose}>
      {/* Section 1: Overview */}
      <PolicySection title="1. Overview">

        <div className="text-sm leading-6">
          <table className="w-full text-left border-collapse">
            <tbody className="divide-y divide-white/5 text-sm text-neutral-200">
              <tr>
                <td className="py-3 pr-2 font-semibold text-white w-1/3">Event</td>
                <td className="py-3 pr-2 text-neutral-100">Exxat X GCET Hackathon 2027</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Grand Finale Dates</td>
                <td className="py-3 pr-2 text-neutral-100">January 30 – January 31, 2027 (24 Hours On-Site)</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Format</td>
                <td className="py-3 pr-2 text-white">Hybrid — Round 1 Virtual, Round 2 Offline Finale (GCET Campus, Anand)</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Team Size</td>
                <td className="py-3 pr-2 text-neutral-100 font-semibold">1 to 6 members</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Total Prize Pool</td>
                <td className="py-3 pr-2 font-bold text-white">₹1,50,000 + Exxat PPO Opportunities</td>
              </tr>
            </tbody>
          </table>
        </div>
      </PolicySection>

      {/* Section 2: Eligibility & Team Formation */}
      <PolicySection title="2. Eligibility &amp; Team Formation">
        <p>
          <strong className="text-white">2.1.</strong> Open to 3rd-year and 4th-year undergraduates, postgraduate IT scholars, and recent graduates (within 1 year of passing) from Computer Engineering, IT, AI &amp; DS, and allied disciplines from any recognized university across India.
        </p>
        <p>
          <strong className="text-white">2.2.</strong> Teams may consist of <strong className="text-white">1 to 6 members</strong>. Solo participation is fully permitted.
        </p>
        <p>
          <strong className="text-white">2.3.</strong> Cross-college and interdisciplinary team collaborations are fully permitted and encouraged.
        </p>
        <p>
          <strong className="text-white">2.4.</strong> A participant may be part of only <strong className="text-white">one</strong> team for the duration of the hackathon.
        </p>
        <p>
          <strong className="text-white">2.5.</strong> Team composition cannot be modified after Round 1 submission without prior written approval from the organizing committee.
        </p>
      </PolicySection>

      {/* Section 3: Registration */}
      <PolicySection title="3. Registration">
        <p>
          <strong className="text-white">3.1.</strong> Registration is 100% free and must be submitted through the official portal before <strong className="text-white">January 15, 2027, 11:59 PM</strong>.
        </p>
        <p>
          <strong className="text-white">3.2.</strong> Each team must designate a <strong className="text-white">Team Lead</strong>, who will serve as the primary liaison for all official notifications.
        </p>
        <p>
          <strong className="text-white">3.3.</strong> All finalist team members must present a valid college ID card or bonafide credential along with government identification at the on-site registration desk at GCET Anand.
        </p>
        <p>
          <strong className="text-white">3.4.</strong> A formal registration acknowledgment and unique application ID will be provided upon submission.
        </p>
      </PolicySection>

      {/* Section 4: Round 1 — Virtual Round */}
      <PolicySection title="4. Round 1 — Virtual Round">
        <p><strong className="text-white">4.1. Format:</strong> Online proposal and prototype abstract submission via the portal.</p>
        <p><strong className="text-white">4.2. Timeline:</strong> January 15 – January 18, 2027 (11:59 PM).</p>
        <p><strong className="text-white">4.3. Deliverables:</strong></p>
        <ul className="list-disc pl-6 space-y-1 text-neutral-200">
          <li>Comprehensive project abstract (maximum 500 words)</li>
          <li>Problem statement analysis, user persona, and proposed technical architecture</li>
          <li>Proposed technology stack and database schema</li>
          <li>Public GitHub repository link or interactive prototype demo (optional but recommended)</li>
        </ul>
        <p>
          <strong className="text-white">4.4. Evaluation:</strong> Solutions are rigorously reviewed by Exxat architects and GCET faculty on innovation (35%), feasibility (35%), and technical design (30%).
        </p>
        <p>
          <strong className="text-white">4.5. Finalist Announcement:</strong> Top 30 finalist teams will be announced on <strong className="text-white">January 22, 2027</strong> via email and the dashboard.
        </p>
      </PolicySection>

      {/* Section 5: Round 2 — 24-Hour Grand Finale */}
      <PolicySection title="5. Round 2 — 24-Hour Grand Finale">
        <p><strong className="text-white">5.1. Format:</strong> 24-hour on-site hackathon at GCET Campus, Vallabh Vidyanagar, Anand.</p>
        <p><strong className="text-white">5.2. Reporting &amp; Check-In:</strong> January 30, 2027, 9:00 AM IST.</p>
        <p><strong className="text-white">5.3. Mentoring Rounds:</strong> Teams receive scheduled 1-on-1 architecture reviews with senior Exxat engineers during the sprint.</p>
        <p><strong className="text-white">5.4. Pitching &amp; Demo Day:</strong> January 31, 2027. Each finalist team receives 7 minutes for live presentation and prototype demonstration, followed by 3 minutes of jury Q&amp;A.</p>
        <p>
          <strong className="text-white">5.5. On-Site Build:</strong> Core functional logic must be developed during the 24-hour sprint. Any pre-existing open-source boilerplate must be declared during evaluation.
        </p>
        <p>
          <strong className="text-white">5.6. Venue Amenities:</strong> High-speed Wi-Fi, power connectivity, meals, midnight refreshments, and rest zones are provided by the organizers.
        </p>
      </PolicySection>

      {/* Section 6: Submission Guidelines (Round 2) */}
      <PolicySection title="6. Submission Guidelines (Round 2)">
        <p>
          <strong className="text-white">6.1.</strong> Final submissions must include: live working demo, source code repository with clear documentation, and a slide deck.
        </p>
        <p>
          <strong className="text-white">6.2.</strong> Strict submission cutoff will be enforced at code freeze time on January 31.
        </p>
        <p>
          <strong className="text-white">6.3.</strong> Open-source libraries and frameworks are permitted. Use of third-party paid APIs must be disclosed.
        </p>
        <p>
          <strong className="text-white">6.4.</strong> AI coding assistants may be utilized for productivity; however, core logic, algorithmic implementation, and architectural design must be the original work of the team.
        </p>
      </PolicySection>

      {/* Section 7: Judging Criteria */}
      <PolicySection title="7. Judging Criteria">

        <div className="text-sm leading-6">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-white/10 bg-surface-2/80 text-sm text-neutral-200">
                <th className="py-3 pr-2">Criteria</th>
                <th className="py-3 pr-2 text-right">Weightage</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/5 text-sm text-neutral-200">
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Innovation &amp; Originality</td>
                <td className="py-3 pr-2 text-right text-white font-bold">25%</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Technical Implementation &amp; Code Quality</td>
                <td className="py-3 pr-2 text-right text-white font-bold">25%</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">UI/UX Design &amp; Accessibility</td>
                <td className="py-3 pr-2 text-right text-white font-bold">15%</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Functionality / Working Prototype Demo</td>
                <td className="py-3 pr-2 text-right text-white font-bold">20%</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Presentation, System Flow &amp; Q&amp;A</td>
                <td className="py-3 pr-2 text-right text-white font-bold">10%</td>
              </tr>
              <tr>
                <td className="py-3 pr-2 font-semibold text-white">Enterprise Scalability &amp; Impact (Exxat evaluation)</td>
                <td className="py-3 pr-2 text-right text-white font-bold">5%</td>
              </tr>
            </tbody>
          </table>
        </div>

        <p>
          <strong className="text-white">7.1.</strong> All evaluations by the expert jury panel are final and binding.
        </p>
      </PolicySection>

      {/* Section 8: Code of Conduct & Disqualification */}
      <PolicySection title="8. Code of Conduct">
        <p><strong className="text-white">8.1.</strong> All participants must conduct themselves with professionalism and respect toward mentors, judges, peers, and volunteers.</p>
        <p><strong className="text-white">8.2.</strong> Immediate disqualification will result from plagiarism, harassment, sabotage, or violation of campus safety rules.</p>
        <p><strong className="text-white">8.3.</strong> Participants retain full intellectual property rights over their created solutions.</p>
      </PolicySection>

      {/* Section 9: Prizes & Rewards */}
      <PolicySection title="9. Prizes &amp; Recognition">
        <p>
          <strong className="text-white">9.1.</strong> Total Cash Pool: <strong className="text-white">₹1,50,000</strong> distributed as follows:
        </p>
        <ul className="list-disc pl-6 space-y-1 text-neutral-200">
          <li><strong className="text-white">1st Place:</strong> ₹75,000 + Winner Trophy &amp; Certificates</li>
          <li><strong className="text-white">1st Runner Up:</strong> ₹45,000 + Silver Award &amp; Certificates</li>
          <li><strong className="text-white">2nd Runner Up:</strong> ₹25,000 + Bronze Award &amp; Certificates</li>
        </ul>
        <p>
          <strong className="text-white">9.2.</strong> Outstanding performers will receive direct PPO and internship interview fast-tracks with Exxat Systems.
        </p>
      </PolicySection>

      {/* Section 10: Secretariat Contacts */}
      <PolicySection title="10. Secretariat Contacts">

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
            <div className="text-sm text-neutral-200 space-y-0.5">
              <div>Hetal Gaudani: +91 7567227626</div>
              <div>Vedant Mandanka: +91 9099904030</div>
              <div>Meet Desai: +91 8160711609</div>
            </div>
          </div>
        </div>

        <div className="flex items-start space-x-2.5">
          <div className="text-sm text-neutral-200">
            <span className="font-semibold text-white">Venue:</span> G H Patel College of Engineering &amp; Technology, Bakrol Road, Vallabh Vidyanagar, Anand, Gujarat — 388120
          </div>
        </div>
      </PolicySection>

      {/* Copyright */}
      <div className="pt-4 border-t border-white/10 text-center text-sm text-neutral-300">
        <p>{eventName}</p>
      </div>

    </PolicyReader>
  );
};
