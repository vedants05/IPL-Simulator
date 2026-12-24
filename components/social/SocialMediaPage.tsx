"use client";
import NextImage from "next/image";
import { socialAccountLogo } from "@/lib/data/socialAccountLogos";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, Award, BadgeCheck, Bell, Bookmark, CalendarDays, Camera, ChevronDown, CircleHelp, Compass, Heart, Home, Image, Mail, MessageCircle, MoreHorizontal, Play, Plus, Repeat2, Search, Send, Settings, Share2, Shield, Smile, Star, Users, Video, X, Zap } from "lucide-react";
import { isManagerSocialEntry, publishSocialPosts, publishSocialReply, readOrCreateSocialThread, readSocialFeedPage, readThreadReplies, readResponseIds, readSocialActivity, readSocialIds, searchSocialRoots, readEngagementCounts, type FeedCursor, type PublishedSocialPost } from "@/lib/logic/socialPublication";
import { eventVoices, matchVoices, seasonMilestones, previewVoices, selectSocialFeed, socialAuthorClub, socialAuthorName, socialReplyAuthors, type SocialEvents } from "@/lib/logic/socialVoices";
import { buildReplyEntityIndex, interpretSocialReply, socialReplyBranch, type ReplyEntity } from "@/lib/logic/socialReplyInterpretation";
import { conversationFact } from "@/lib/logic/socialConversationEvidence";
import { classifyReplyText } from "@/lib/logic/socialReplyClassifier";
import { planManagerResponses } from "@/lib/logic/socialManagerReplies";
import { useDeveloperToolsEnabled } from "@/lib/logic/developerTools";
import type { Player, Team } from "@/lib/types";
import { type SeasonPhase, type SocialPostTopic } from "@/lib/data/socialMediaPosts";
import { SOCIAL_OPINION_TEMPLATES, type SocialOpinionTrigger } from "@/lib/data/socialMediaOpinions";
import { getTriggeredTeamSocialComments } from "@/lib/data/socialMediaTeamComments";
import { SOCIAL_COMMENTS, matchesEligibility, type SocialPlatform } from "@/lib/data/socialComments";
import { PublicationPhoto } from "@/components/shared/PublicationPhoto";
import { fieldingHighlight, matchPhotoEvents, socialPhoto } from "@/lib/logic/publicationPhoto";
import type { MatchSimulationRecord } from "@/lib/logic/matchSimulation";
import { hasArchivedDeliveries, loadMatchSimulations } from "@/lib/logic/matchSimulationStorage";
import { addDaysToDateKey, getSeasonScheduleAnnouncementDate } from "@/lib/logic/careerCalendar";
import { formatLongDisplayDate, formatDisplayDate, formatDateKeysInText } from "@/lib/logic/displayDate";
import { createSocialReplies, extendSocialReplies, legacySelectedSocialReplies, readableSocialReplyCount, reconcileSocialMatchAudience, repairDetachedSocialReplies, socialEngagement, socialReplyLikes } from "@/lib/logic/socialEngagement";
import { formatSocialTimestamp } from "@/lib/logic/socialTimestamp";
import {
  formatPerformanceFooter,
  commentRequiresStatEvidence,
  hasUnverifiableDeliveryClaim,
  hasUnsupportedContextClaim,
  hasUnsupportedNumericClaim,
  isFinalBallWinningClaim,
  passesPerformanceEvidence,
  performanceScope,
  performanceSentiment,
} from "@/lib/logic/socialCommentPolicy";

interface SocialPlayerStats {
  id: string; runs: number; balls: number; wickets: number; runsConceded: number; oversBowled: number; matches: number;
  dismissal?: string; fours?: number; sixes?: number;
}
interface SocialFixture {
  id: string; matchNumber: number; teamA: string; teamB: string; played: boolean; winner?: string; date?: string;
  scoreA?: { runs: number; wickets: number; overs: number };
  scoreB?: { runs: number; wickets: number; overs: number };
  scorecard?: {
    inningsA: { batting: SocialScorecardPlayer[]; bowling: SocialScorecardPlayer[] };
    inningsB: { batting: SocialScorecardPlayer[]; bowling: SocialScorecardPlayer[] };
  };
  stage?: string;
  simulation?: MatchSimulationRecord;
}
interface SocialScorecardPlayer {
  id: string; runs?: number; balls?: number; fours?: number; sixes?: number; wickets?: number; runsConceded?: number; overs?: number; dismissal?: string;
}
import type { TeamSupporterView } from "@/lib/logic/supporters";

interface SocialMediaPageProps {
  supporters?: TeamSupporterView | null;
  events: SocialEvents;
  initialPlatform?: SocialPlatform;
  saveId: string;
  teams: Record<string, Team>;
  team: Team; players: Record<string, Player>; playerStats: Record<string, SocialPlayerStats>;
  battingFirstXI: string[]; bowlingFirstXI: string[]; fixtures: SocialFixture[];
  captainId: string | null; impactPlayerIds: Array<string | null>; currentDate: string; currentSeason: number;
  archivedSeasons?: readonly { season: number; fixtures?: readonly unknown[]; playerMatchLogs?: Record<string, unknown[]> }[];
  matchArchiveId?: string;
}
interface FanPost {
  graphic?: PublishedSocialPost["graphic"];
  id: string; username: string; comment: string; topic: SocialPostTopic; tag: string; publishedAt: string;
}

function PlatformLogo({ platform, size = 16 }: { platform: SocialPlatform; size?: number }) {
  if (platform === "x") {
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24h-6.657l-5.214-6.817-5.966 6.817H1.68l7.73-8.835L1.254 2.25h6.826l4.713 6.231 5.451-6.231Zm-1.161 17.52h1.833L7.084 4.126H5.117L17.083 19.77Z" /></svg>;
  }
  if (platform === "reddit") {
    return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M21.5 12.1c0-1.3-1.05-2.35-2.35-2.35-.64 0-1.22.26-1.64.68-1.3-.9-2.98-1.48-4.84-1.55l.82-3.85 2.67.57a1.65 1.65 0 1 0 .23-1.02l-3.23-.69a.5.5 0 0 0-.6.38l-.95 4.59c-1.9.05-3.62.63-4.94 1.54a2.35 2.35 0 1 0-3.95 1.7c-.04.24-.06.48-.06.73 0 3.67 4.18 6.65 9.34 6.65s9.34-2.98 9.34-6.65c0-.25-.02-.49-.06-.73.14-.01.28-.03.42-.05 1.06-.16 1.86-1.08 1.86-2.15ZM8.5 13.2a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Zm6.98 3.3c-1.05 1-2.74 1.5-5.03 1.5s-3.98-.5-5.03-1.5a.5.5 0 1 1 .69-.72c.8.77 2.21 1.22 4.34 1.22s3.54-.45 4.34-1.22a.5.5 0 1 1 .69.72Zm.02-3.3a1.1 1.1 0 1 1 0-2.2 1.1 1.1 0 0 1 0 2.2Z" /></svg>;
  }
  return <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".8" fill="currentColor" stroke="none" /></svg>;
}
const hashtagSafe = (value: string) => value.replace(/[^A-Za-z0-9]/g, "");
const toCamelCase = (str: string): string => {
  return str
    .replace(/^team_/, "")
    .split(/[_\s]+/)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
    .join("");
};
const navIcon = (label: string, platform: SocialPlatform) => {
  const size = 19;
  if (label === "Bookmarks" || label === "Saved") return <Bookmark size={size} />;
  if (label === "Profile") return <Users size={size} />;
  if (platform === "x") {
    const icons: Record<string, ReactNode> = { Home: <Home size={size} />, Explore: <Search size={size} />, Notifications: <Bell size={size} />, Messages: <Mail size={size} /> };
    return icons[label] ?? <MoreHorizontal size={size} />;
  }
  if (platform === "reddit") {
    const icons: Record<string, ReactNode> = { Home: <Home size={size} />, Popular: <TrendingIcon size={size} />, All: <Compass size={size} />, Communities: <Users size={size} />, "Custom Feeds": <Bookmark size={size} /> };
    return icons[label] ?? <MoreHorizontal size={size} />;
  }
  const icons: Record<string, ReactNode> = { Home: <Home size={size} />, Search: <Search size={size} />, Explore: <Compass size={size} />, Reels: <Play size={size} />, Messages: <Send size={size} /> };
  return icons[label] ?? <MoreHorizontal size={size} />;
};
function TrendingIcon({ size = 19 }: { size?: number }) { return <span style={{ fontSize: size, lineHeight: 1 }}>↗</span>; }
function PlusIcon() { return <Plus size={17} />; }
function OfficialBadge({ label = "Verified official account" }: { label?: string }) {
  return <BadgeCheck role="img" aria-label={label} className="inline-block shrink-0 text-sky-400" size="1.1em" fill="currentColor" stroke="black" />;
}

const verifiedPersonTags: Partial<Record<string, string>> = {
  PlayersView: "Verified player",
  CaptainsCorner: "Verified player",
  Recovery: "Verified player",
  Debut: "Verified player",
  FormerPlayers: "Verified former player",
  Farewell: "Verified former player",
  Dugout: "Verified staff member",
  CoachingRoom: "Verified staff member",
};

function SocialAccountAvatar({
  username,
  size,
  fallbackClassName,
}: {
  username: string;
  size: number;
  fallbackClassName?: string;
}) {
  const logo = socialAccountLogo(username);
  if (logo) {
    return (
      <span className="block shrink-0 self-start overflow-hidden rounded-full" style={{ width: size, height: size }}>
        <NextImage src={logo} alt="" width={size} height={size} unoptimized className="block size-full object-contain" />
      </span>
    );
  }
  if (!fallbackClassName) return null;
  return (
    <span aria-hidden="true" style={{ width: size, height: size }} className={`flex shrink-0 items-center justify-center rounded-full font-bold ${fallbackClassName}`}>
      {username.replace(/^[ru]\//, "").charAt(0).toUpperCase()}
    </span>
  );
}

function PersonBadge({ tag }: { tag: string }) {
  const label = verifiedPersonTags[tag];
  return label ? <span className="ml-1 inline-flex align-middle"><OfficialBadge label={label} /></span> : null;
}
const fanNamePrefixes = ["Diehard", "Loyal", "True", "Proud", "United", "Daily", "Super", "Ultimate", "Real", "The"];
const fanNameSuffixes = ["Army", "FanClub", "Faithful", "Supporters", "Addict", "Nation", "Central", "Updates", "Corner", "Club"];
const regionalFanPrefixes = ["City", "Metro", "Capital", "Eastern", "Western", "Northern", "Southern", "Coastal", "Local", "State"];
const regionalFanSuffixes = ["Fans", "Supporters", "Followers", "Voices", "Army"];
const TEAM_REGION: Record<string, string> = { KKR: "Kolkata", MI: "Mumbai", RCB: "Bengaluru", CSK: "Chennai", DC: "Delhi", SRH: "Hyderabad", RR: "Rajasthan", PBKS: "Punjab", GT: "Gujarat", LSG: "Lucknow" };
const REGIONAL_NAMES: Record<string, string[]> = {
  KKR: ["Anirban Das", "Soham Banerjee", "Ritwick Ghosh", "Madhurima Sen", "Arindam Roy", "Debarati Bose", "Sayan Mukherjee", "Ishita Chatterjee", "Kunal Bhattacharya", "Moumita Dutta", "Anirban Ghosh", "Soham Roy", "Ritwick Das", "Madhurima Bose", "Arindam Sen", "Debarati Roy", "Sayan Banerjee", "Ishita Dutta", "Kunal Ghosh", "Moumita Sen", "Abir Chatterjee", "Riya Mukherjee", "Pratik Das", "Tania Bose", "Subhajit Roy", "Ananya Sen", "Joy Banerjee", "Poulomi Ghosh", "Niladri Dutta", "Sreya Chatterjee", "Aritra Bose", "Roshni Das", "Kaushik Sen", "Nandita Roy", "Soumya Banerjee", "Mainak Ghosh", "Rupsa Dutta", "Tanmay Mukherjee", "Diya Bose", "Arnab Chatterjee", "Payel Sen", "Sourav Das", "Mitali Roy", "Debojit Banerjee", "Tuli Ghosh", "Abhishek Dutta", "Rimjhim Bose", "Rajdeep Sen", "Sohini Roy", "Ayan Mukherjee"],
  MI: ["Aarav Mehta", "Isha Shah", "Rohan Desai", "Kavya Patel", "Aditya Joshi", "Neha Kulkarni", "Siddharth Naik", "Aditi Bhosale", "Rahul More", "Mira Kamat", "Arjun Mehta", "Pooja Shah", "Vivek Desai", "Riya Patel", "Nikhil Joshi", "Ananya Kulkarni", "Omkar Naik", "Sneha Bhosale", "Yash More", "Tara Kamat", "Dhruv Mehta", "Mansi Shah", "Karan Desai", "Priya Patel", "Amit Joshi", "Rutuja Kulkarni", "Sahil Naik", "Mrunal Bhosale", "Tejas More", "Avni Kamat", "Harsh Mehta", "Diya Shah", "Manav Desai", "Ira Patel", "Rishabh Joshi", "Sayali Kulkarni", "Atharva Naik", "Tanvi Bhosale", "Samar More", "Naina Kamat", "Ved Mehta", "Shreya Shah", "Anuj Desai", "Kriti Patel", "Parth Joshi", "Madhavi Kulkarni", "Sanket Naik", "Rhea Bhosale", "Akash More", "Sonal Kamat"],
  RCB: ["Arjun Gowda", "Kavya Shetty", "Rohan Hegde", "Ananya Rao", "Kiran Kumar", "Divya Nair", "Vikram Reddy", "Meera Pai", "Aditya Bhat", "Sneha Murthy", "Rahul Gowda", "Pooja Shetty", "Sanjay Hegde", "Nisha Rao", "Varun Kumar", "Deepa Nair", "Pranav Reddy", "Asha Pai", "Manoj Bhat", "Ritu Murthy", "Darshan Gowda", "Shreya Shetty", "Nithin Hegde", "Swathi Rao", "Harish Kumar", "Lakshmi Nair", "Abhishek Reddy", "Radhika Pai", "Karthik Bhat", "Shalini Murthy", "Yash Gowda", "Pallavi Shetty", "Suraj Hegde", "Nandini Rao", "Suresh Kumar", "Keerthi Nair", "Naveen Reddy", "Anu Pai", "Girish Bhat", "Maya Murthy", "Dhanush Gowda", "Ishani Shetty", "Manoj Hegde", "Aishwarya Rao", "Rakesh Kumar", "Sahana Nair", "Ravi Reddy", "Nikita Pai", "Vijay Bhat", "Chaitra Murthy"],
  CSK: ["Arun Subramanian", "Meena Krishnan", "Karthik Iyer", "Anjali Natarajan", "Vignesh Kumar", "Divya Srinivasan", "Suresh Balaji", "Lakshmi Rajan", "Pradeep Shankar", "Kavitha Menon", "Aravind Subramanian", "Janani Krishnan", "Ramesh Iyer", "Shalini Natarajan", "Dinesh Kumar", "Revathi Srinivasan", "Mohan Balaji", "Meera Rajan", "Sathish Shankar", "Priya Menon", "Bharath Subramanian", "Nithya Krishnan", "Gokul Iyer", "Swetha Natarajan", "Surya Kumar", "Harini Srinivasan", "Vijay Balaji", "Aarthi Rajan", "Muthu Shankar", "Anu Menon", "Sanjay Subramanian", "Keerthana Krishnan", "Ravi Iyer", "Deepa Natarajan", "Prakash Kumar", "Sangeetha Srinivasan", "Kannan Balaji", "Malar Rajan", "Mani Shankar", "Vani Menon", "Ashwin Subramanian", "Gayathri Krishnan", "Vimal Iyer", "Divya Natarajan", "Hari Kumar", "Nandhini Srinivasan", "Arun Balaji", "Pavithra Rajan", "Siva Shankar", "Revathi Menon"],
  DC: ["Arjun Sharma", "Aditi Malhotra", "Rohan Kapoor", "Neha Verma", "Kunal Bhatia", "Riya Sethi", "Manav Khanna", "Ishita Suri", "Rahul Arora", "Simran Ahuja", "Aman Sharma", "Pooja Malhotra", "Varun Kapoor", "Nisha Verma", "Aditya Bhatia", "Ananya Sethi", "Siddharth Khanna", "Kritika Suri", "Vivek Arora", "Mehak Ahuja", "Yuvraj Sharma", "Sakshi Malhotra", "Harsh Kapoor", "Tanya Verma", "Ankit Bhatia", "Shreya Sethi", "Rishabh Khanna", "Aarohi Suri", "Nakul Arora", "Divya Ahuja", "Mohit Sharma", "Ritika Malhotra", "Kabir Kapoor", "Ira Verma", "Gaurav Bhatia", "Kashish Sethi", "Varun Khanna", "Mansi Suri", "Abhinav Arora", "Nandini Ahuja", "Aakash Sharma", "Prerna Malhotra", "Kartik Kapoor", "Radhika Verma", "Samar Bhatia", "Ishani Sethi", "Vikrant Khanna", "Aanya Suri", "Rajat Arora", "Sonal Ahuja"],
  SRH: ["Arjun Reddy", "Kavya Rao", "Rohan Varma", "Ananya Naidu", "Vikram Goud", "Divya Rani", "Sandeep Yadav", "Meghana Prasad", "Nikhil Raju", "Lakshmi Devi", "Aditya Reddy", "Pooja Rao", "Harish Varma", "Siri Naidu", "Kiran Goud", "Swathi Rani", "Ravi Yadav", "Keerthi Prasad", "Manoj Raju", "Anusha Devi", "Sumanth Reddy", "Nitya Rao", "Tarun Varma", "Bhavya Naidu", "Mahesh Goud", "Pallavi Rani", "Rakesh Yadav", "Akhila Prasad", "Vamsi Raju", "Sravani Devi", "Sai Reddy", "Mounika Rao", "Vishal Varma", "Lasya Naidu", "Ravi Goud", "Harika Rani", "Praveen Yadav", "Madhavi Prasad", "Karthik Raju", "Sowmya Devi", "Naveen Reddy", "Apoorva Rao", "Girish Varma", "Tejaswini Naidu", "Raghu Goud", "Niharika Rani", "Srinivas Yadav", "Bhavani Prasad", "Chandu Raju", "Uma Devi"],
  RR: ["Aarav Singh", "Diya Rathore", "Rohan Sharma", "Kavya Chauhan", "Vikram Singh", "Meera Shekhawat", "Aditya Rajput", "Isha Solanki", "Manav Gehlot", "Nisha Kachhwaha", "Arjun Singh", "Pooja Rathore", "Karan Sharma", "Ananya Chauhan", "Rahul Singh", "Riya Shekhawat", "Yash Rajput", "Simran Solanki", "Sahil Gehlot", "Aditi Kachhwaha", "Dhruv Singh", "Mansi Rathore", "Mohit Sharma", "Tanya Chauhan", "Aman Singh", "Kriti Shekhawat", "Rajat Rajput", "Neha Solanki", "Harsh Gehlot", "Pallavi Kachhwaha", "Rishabh Singh", "Sakshi Rathore", "Nakul Sharma", "Ira Chauhan", "Vivek Singh", "Shreya Shekhawat", "Kunal Rajput", "Mira Solanki", "Gaurav Gehlot", "Radhika Kachhwaha", "Yuvraj Singh", "Kashish Rathore", "Ankit Sharma", "Aarohi Chauhan", "Varun Singh", "Nandini Shekhawat", "Samar Rajput", "Roshni Solanki", "Vikas Gehlot", "Asha Kachhwaha"],
  PBKS: ["Gurpreet Singh", "Jasleen Kaur", "Harpreet Gill", "Simran Sandhu", "Amrit Bains", "Navjot Dhillon", "Maninder Sidhu", "Rajveer Brar", "Amandeep Saini", "Kiran Chahal", "Gagandeep Singh", "Mandeep Kaur", "Balraj Gill", "Preet Sandhu", "Jasbir Bains", "Sukhwinder Dhillon", "Davinder Sidhu", "Harman Brar", "Ravinder Saini", "Gurkirat Chahal", "Jagdeep Singh", "Navneet Kaur", "Karan Gill", "Taran Sandhu", "Anoop Bains", "Manpreet Dhillon", "Gurman Sidhu", "Amar Brar", "Dilpreet Saini", "Jasraj Chahal", "Sandeep Singh", "Kirandeep Kaur", "Hardeep Gill", "Sukhman Sandhu", "Balwinder Bains", "Jaskaran Dhillon", "Gursharan Sidhu", "Rupinder Brar", "Tejinder Saini", "Manraj Chahal", "Kuldeep Singh", "Amandeep Kaur", "Gurtej Gill", "Harnoor Sandhu", "Jatinder Bains", "Parminder Dhillon", "Sarabjit Sidhu", "Ranjit Brar", "Kamal Saini", "Gurleen Chahal"],
  GT: ["Aarav Patel", "Diya Shah", "Rohan Desai", "Kavya Mehta", "Dhruv Joshi", "Isha Trivedi", "Harsh Dave", "Mira Vyas", "Karan Bhatt", "Pooja Modi", "Aditya Patel", "Riya Shah", "Vivek Desai", "Ananya Mehta", "Nikhil Joshi", "Neha Trivedi", "Yash Dave", "Sonal Vyas", "Parth Bhatt", "Aditi Modi", "Meet Patel", "Kajal Shah", "Siddharth Desai", "Mansi Mehta", "Jay Joshi", "Krisha Trivedi", "Mihir Dave", "Riddhi Vyas", "Kunal Bhatt", "Rupal Modi", "Dev Patel", "Pallavi Shah", "Manan Desai", "Ira Mehta", "Hiren Joshi", "Janki Trivedi", "Raj Dave", "Nisha Vyas", "Aakash Bhatt", "Hetal Modi", "Kartik Patel", "Nandini Shah", "Chirag Desai", "Ami Mehta", "Rakesh Joshi", "Bhavika Trivedi", "Tushar Dave", "Mitali Vyas", "Sahil Bhatt", "Sonali Modi"],
  LSG: ["Aarav Singh", "Ananya Tripathi", "Rohan Verma", "Kavya Mishra", "Aditya Srivastava", "Isha Shukla", "Vivek Yadav", "Neha Tiwari", "Kunal Pandey", "Riya Awasthi", "Arjun Singh", "Pooja Tripathi", "Rahul Verma", "Diya Mishra", "Siddharth Srivastava", "Nisha Shukla", "Amit Yadav", "Meera Tiwari", "Varun Pandey", "Simran Awasthi", "Yash Singh", "Kriti Tripathi", "Mohit Verma", "Tanya Mishra", "Rishabh Srivastava", "Anjali Shukla", "Harsh Yadav", "Shreya Tiwari", "Samar Pandey", "Ira Awasthi", "Vikrant Singh", "Radhika Tripathi", "Ankit Verma", "Aarohi Mishra", "Nakul Srivastava", "Mansi Shukla", "Gaurav Yadav", "Pallavi Tiwari", "Kartik Pandey", "Nandini Awasthi", "Aman Singh", "Ritu Tripathi", "Saurabh Verma", "Poonam Mishra", "Abhishek Srivastava", "Sakshi Shukla", "Ravi Yadav", "Swati Tiwari", "Dev Pandey", "Kashish Awasthi"],
};
const fanAccountName = (teamCode: string, index: number) => {
  const clean = hashtagSafe(teamCode).toUpperCase();
  const region = TEAM_REGION[clean] ?? clean;
  // The two generated pools provide 100 club handles and 50 regional handles
  // per club, while the index keeps the result stable between renders.
  if (index % 3 === 0) return REGIONAL_NAMES[clean]?.[index % 50] ?? `${region}${regionalFanPrefixes[index % 10]}${regionalFanSuffixes[Math.floor(index / 10) % 5]}`;
  return `${clean}${fanNamePrefixes[index % 10]}${fanNameSuffixes[Math.floor(index / 10) % 10]}`;
};
const legacyCommentsEnabled = () => false;


const sortPostsChronologically = (posts: FanPost[]) => [...posts].sort((left, right) => (
  left.publishedAt.localeCompare(right.publishedAt) || left.id.localeCompare(right.id)
));

const playerRating = (player: Player) => Math.max(player.currentBatting, player.currentBowling);
const isPrimaryBatter = (player: Player) => (
  player.role === "Batsman"
  || player.role === "WK-Batsman"
  || Boolean(player.isWicketkeeper)
  || (player.role === "All-Rounder" && player.currentBatting >= player.currentBowling)
);
const isPrimaryBowler = (player: Player) => (
  player.role === "Pace Bowler"
  || player.role === "Spin Bowler"
  || (player.role === "All-Rounder" && player.currentBowling > player.currentBatting)
);
const battingAverage = (stats?: SocialPlayerStats) => stats?.matches ? stats.runs / stats.matches : 0;
const economy = (stats?: SocialPlayerStats) => stats?.oversBowled ? stats.runsConceded / stats.oversBowled : 0;
const formatAuctionPrice = (price: number) => price >= 100
  ? `₹${(price / 100).toFixed(price % 100 === 0 ? 0 : 2)} Cr`
  : `₹${price} Lakhs`;
const inningsEconomy = (runs: number, overs: number) => {
  const wholeOvers = Math.floor(overs);
  const balls = wholeOvers * 6 + Math.round((overs - wholeOvers) * 10);
  return balls > 0 ? runs / balls * 6 : 0;
};
const isCloseFixture = (fixture: SocialFixture) => {
  if (!fixture.scoreA || !fixture.scoreB || !fixture.winner) return false;
  if (fixture.winner === fixture.teamB) return fixture.scoreB.overs >= 19;
  return Math.abs(fixture.scoreA.runs - fixture.scoreB.runs) <= 15;
};

function decisiveWinningDelivery(fixture: SocialFixture | undefined) {
  const simulation = fixture?.simulation;
  const chase = simulation?.innings[1];
  if (!simulation || !chase || simulation.winnerId !== chase.battingTeamId) return null;
  const target = chase.target ?? simulation.innings[0].runs + 1;
  const deliveries = chase.oversDetail.flatMap((over) => over.deliveries);
  const winner = deliveries.find((delivery) => delivery.scoreAfter >= target);
  return winner && winner === deliveries.at(-1) ? winner : null;
}

function finalBallWinningFact(fixture: SocialFixture | undefined) {
  const winner = decisiveWinningDelivery(fixture);
  return winner?.legalBallNumber === 120 ? winner : null;
}

const TEAM_COLOUR_NAMES: Record<string, string> = {
  MI: "blue and gold", CSK: "yellow", KKR: "purple and gold", RCB: "red and black", DC: "red and blue",
  SRH: "orange and black", PBKS: "red and silver", RR: "pink and blue", GT: "navy and gold", LSG: "blue and orange",
};

// These catalogue sections make player-performance claims by design. Their
// evidence requirement is structural and does not depend on words found in
// the rendered comment.
const PLAYER_PERFORMANCE_TAGS = new Set([
  "batting_form", "bowling_form", "price_tag_pressure", "youngsters", "impact_sub", "balance",
  "losing_cause_batting", "losing_cause_bowling", "losing_cause_allRounder", "silver_lining",
  "tournament_mvp", "carry_to_top4", "final_performances", "squad_retentions", "ex_player_regret",
]);
const POSITIVE_PERFORMANCE_TEMPLATE_IDS = new Set([
  "early_price_x_006", "mid_price_x_006",
  ...["001", "003", "004", "006", "007", "009", "010"].flatMap((suffix) => [`early_price_reddit_${suffix}`, `mid_price_reddit_${suffix}`]),
  "knocked_price_x_002", "knocked_price_x_003", "knocked_price_x_005",
  "knocked_price_reddit_002", "knocked_price_reddit_003", "knocked_price_reddit_005",
  "knocked_price_insta_002", "knocked_price_insta_004",
  ...["002", "004", "006", "012", "014"].flatMap((suffix) => [`ns_retain_x_${suffix}`, `ns_retain_reddit_${suffix}`, `ns_retain_instagram_${suffix}`]),
]);
const NEGATIVE_PERFORMANCE_TEMPLATE_IDS = new Set([
  "early_price_reddit_002", "early_price_reddit_008", "mid_price_reddit_002", "mid_price_reddit_008",
  "knocked_price_x_001", "knocked_price_x_004", "knocked_price_reddit_001", "knocked_price_reddit_004",
  ...["001", "003", "007", "011", "013"].flatMap((suffix) => [`ns_retain_x_${suffix}`, `ns_retain_reddit_${suffix}`]),
  "ns_retain_instagram_003", "ns_retain_instagram_013",
]);

const auditedPerformanceSentiment = (template: (typeof SOCIAL_COMMENTS)[number]) => {
  if (POSITIVE_PERFORMANCE_TEMPLATE_IDS.has(template.id)) return "positive" as const;
  if (NEGATIVE_PERFORMANCE_TEMPLATE_IDS.has(template.id)) return "negative" as const;
  return performanceSentiment(template.tone);
};

function positionSuitability(player: Player, lineup: string[]) {
  const lineupIndex = lineup.indexOf(player.id);
  // Players outside the selected XI do not have a batting position. Treating
  // index -1 as the opener was causing lower-order squad players to be used in
  // opening/powerplay comments.
  if (lineupIndex < 0) return { positionName: "squad role", isSuitable: true, reason: "is not in the selected batting XI" };
  const slot = lineupIndex;
  if (slot <= 1) return { positionName: "Opening", isSuitable: Boolean(player.isOpener), reason: player.isOpener ? "is a recognised opener" : "is normally a middle-order batter" };
  if (slot === 2) return { positionName: "#3", isSuitable: Boolean(player.hasBattedAt3), reason: player.hasBattedAt3 ? "has experience at number three" : "has rarely batted at number three" };
  if (slot === 3) return { positionName: "#4", isSuitable: Boolean(player.hasBattedAt4), reason: player.hasBattedAt4 ? "is comfortable at number four" : "is being used outside a familiar role" };
  if (slot === 4) return { positionName: "#5", isSuitable: Boolean(player.hasBattedAt5), reason: player.hasBattedAt5 ? "has experience at number five" : "has limited experience in that position" };
  if (slot <= 6) return { positionName: `#${slot + 1}`, isSuitable: Boolean(player.isFinisher || player.hasBattedAt6 || player.hasBattedAt7), reason: player.isFinisher ? "is a recognised finisher" : "is being asked to finish without a proven history there" };
  return { positionName: `#${slot + 1}`, isSuitable: true, reason: "has a conventional lower-order role" };
}

function derivePhase(teamId: string, fixtures: SocialFixture[], currentDate: string): { phase: SeasonPhase; label: string; recent?: SocialFixture } {
  const teamFixtures = fixtures.filter((fixture) => fixture.teamA === teamId || fixture.teamB === teamId);
  const played = teamFixtures.filter((fixture) => fixture.played).sort((a, b) => a.matchNumber - b.matchNumber);
  const regularPlayed = played.filter((fixture) => !fixture.stage).length;
  const recent = played.at(-1);
  const month = Number(currentDate.slice(5, 7));
  const hasFutureMatch = teamFixtures.some((fixture) => !fixture.played);
  const champion = played.some((fixture) => fixture.stage === "final" && fixture.winner === teamId);
  const eliminatedInPlayoff = Boolean(
    recent?.stage
    && recent.winner
    && recent.winner !== teamId
    && ["eliminator", "qualifier2", "final"].includes(recent.stage),
  );
  let phase: SeasonPhase;
  if (regularPlayed === 0) phase = month <= 1 || month >= 11 ? "post_auction" : "pre_season";
  else if (eliminatedInPlayoff) phase = "knocked_out";
  else if (regularPlayed <= 4) phase = "early_season";
  else if (regularPlayed <= 10) phase = "mid_season";
  else if (regularPlayed < 14) phase = "late_season";
  else if (hasFutureMatch || champion) phase = "playoffs";
  else phase = month >= 6 ? "next_season" : "knocked_out";
  const lastThree = played.slice(-3).map((fixture) => fixture.winner === teamId ? "W" : "L").join("–");
  return {
    phase,
    recent,
    label: recent ? `After Match ${recent.matchNumber}${lastThree ? ` · ${lastThree}` : ""}` : phase === "post_auction" ? "Post-auction reaction" : "Pre-season discussion",
  };
}

function buildFeed(props: SocialMediaPageProps, activePlatform: SocialPlatform): { posts: FanPost[]; phase: SeasonPhase; label: string } {
  const { team, players, playerStats, battingFirstXI, bowlingFirstXI, fixtures } = props;
  const squad = team.squad.map((id) => players[id]).filter((player): player is Player => Boolean(player));
  const fallback = [...squad].sort((a, b) => playerRating(b) - playerRating(a));
  const selectedIds = new Set([...battingFirstXI, ...bowlingFirstXI]);
  const selected = squad.filter((player) => selectedIds.has(player.id));
  const bench = squad.filter((player) => !selectedIds.has(player.id)).sort((a, b) => playerRating(b) - playerRating(a));
  const batters = squad.filter((player) => player.currentBatting >= 68).sort((a, b) => battingAverage(playerStats[b.id]) - battingAverage(playerStats[a.id]));
  const bowlers = squad.filter((player) => player.currentBowling >= 68).sort((a, b) => (playerStats[b.id]?.wickets ?? 0) - (playerStats[a.id]?.wickets ?? 0));
  const underperformers = [...selected].filter((player) => (playerStats[player.id]?.matches ?? 0) >= 2).sort((a, b) => {
    const form = (player: Player) => player.currentBatting >= player.currentBowling
      ? battingAverage(playerStats[player.id])
      : (playerStats[player.id]?.wickets ?? 0) * 12 - economy(playerStats[player.id]);
    return form(a) - form(b);
  });
  const keepers = selected.filter((player) => player.isWicketkeeper || player.role === "WK-Batsman");
  const keeper = keepers[0] ?? squad.find((player) => player.isWicketkeeper || player.role === "WK-Batsman");
  const captain = (props.captainId ? players[props.captainId] : undefined) ?? selected.find((player) => (player.captaincy ?? 0) >= 80);
  const impactPlayers = props.impactPlayerIds.map((id) => id ? players[id] : undefined).filter((player): player is Player => Boolean(player));
  const youngsters = squad.filter((player) => player.age <= 23);
  const veterans = squad.filter((player) => player.age >= 33);
  const openers = squad.filter((player) => player.isOpener || player.onlyOpensOrBenched);
  const finishers = squad.filter((player) => player.isFinisher || player.hasBattedAt6 || player.hasBattedAt7);
  const latestPrice = (player?: Player) => player?.iplHistory.filter((entry) => entry.teamId === team.id && entry.price > 0)
    .sort((a, b) => Number(b.season) - Number(a.season))[0]?.price;
  const pricedPlayers = squad.filter((player) => latestPrice(player) !== undefined).sort((a, b) => (latestPrice(b) ?? 0) - (latestPrice(a) ?? 0));
  const orangeCapCandidates = squad.filter((player) => player.currentBatting >= 80 && (
    player.isOpener || player.onlyOpensOrBenched || player.hasBattedAt3 || player.role === "Batsman" || player.role === "WK-Batsman"
  )).sort((a, b) => b.currentBatting - a.currentBatting || (b.reputation ?? 0) - (a.reputation ?? 0));
  const breakoutCandidates = squad.filter((player) => (
    player.age <= 25 && playerRating(player) >= 74 && playerRating(player) <= 84 && player.iplStats.matches <= 25
  )).sort((a, b) => playerRating(b) - playerRating(a));
  const iplDebutants = selected.filter((player) => player.iplStats.matches === 0);
  const phaseContext = derivePhase(team.id, fixtures, props.currentDate);
  const phasePublishedAt = phaseContext.phase === "post_auction"
    ? `${props.currentSeason}-01-01`
    : phaseContext.phase === "pre_season"
      ? `${props.currentSeason}-03-01`
      : props.currentDate;
  const playedTeamFixtures = fixtures.filter((fixture) => fixture.played && (fixture.teamA === team.id || fixture.teamB === team.id));
  const recent = phaseContext.recent;
  const closeRecentMatch = Boolean(recent && isCloseFixture(recent));
  const seasonBattingScores: Record<string, number[]> = {};
  const seasonBowlingWickets: Record<string, string[]> = {};
  playedTeamFixtures.forEach((fixture) => {
    if (!fixture.scorecard) return;
    const isTeamA = fixture.teamA === team.id;
    const battingInnings = isTeamA ? fixture.scorecard.inningsA : fixture.scorecard.inningsB;
    const bowlingInnings = isTeamA ? fixture.scorecard.inningsB : fixture.scorecard.inningsA;
    battingInnings.batting.forEach((entry) => {
      if (!entry.id || (entry.balls ?? 0) <= 0) return;
      (seasonBattingScores[entry.id] ??= []).push(entry.runs ?? 0);
    });
    bowlingInnings.bowling.forEach((entry) => {
      if (!entry.id || (entry.balls ?? 0) <= 0) return;
      (seasonBowlingWickets[entry.id] ??= []).push(`${entry.wickets ?? 0}/${entry.runsConceded ?? 0}`);
    });
  });
  const teamResults = playedTeamFixtures
    .slice()
    .sort((a, b) => a.matchNumber - b.matchNumber)
    .map((fixture) => fixture.winner === team.id ? "W" : fixture.winner ? "L" : null)
    .filter((result): result is "W" | "L" => Boolean(result));
  const teamWins = teamResults.filter((result) => result === "W").length;
  const teamLosses = teamResults.filter((result) => result === "L").length;
  const lastTeamResult = teamResults.at(-1);
  // The final innings' recorded overs prove whether the match reached the
  // twentieth over. They do not identify the decisive delivery or its
  // striker, which is why those player-specific claims remain suppressed.
  const recentReachedFinalOver = (recent?.scoreB?.overs ?? 0) >= 19;
  const currentResultStreak = (() => {
    if (!lastTeamResult) return 0;
    let count = 0;
    for (let index = teamResults.length - 1; index >= 0 && teamResults[index] === lastTeamResult; index -= 1) count += 1;
    return count;
  })();
  const recentMatchStats: Record<string, SocialPlayerStats> = {};
  if (recent?.scorecard) {
    const userBatting = recent.teamA === team.id ? recent.scorecard.inningsA.batting : recent.scorecard.inningsB.batting;
    const userBowling = recent.teamA === team.id ? recent.scorecard.inningsB.bowling : recent.scorecard.inningsA.bowling;
    userBatting.forEach((entry) => {
      if (!entry.id || (entry.balls ?? 0) <= 0) return;
      recentMatchStats[entry.id] = {
        id: entry.id, runs: entry.runs ?? 0, balls: entry.balls ?? 0,
        wickets: 0, runsConceded: 0, oversBowled: 0, matches: 1,
        dismissal: entry.dismissal,
        fours: entry.fours ?? 0, sixes: entry.sixes ?? 0,
      };
    });
    userBowling.forEach((entry) => {
      if (!entry.id || (entry.overs ?? 0) <= 0) return;
      const current = recentMatchStats[entry.id] ?? {
        id: entry.id, runs: 0, balls: 0, wickets: 0, runsConceded: 0, oversBowled: 0, matches: 1,
      };
      recentMatchStats[entry.id] = {
        ...current,
        wickets: entry.wickets ?? 0,
        runsConceded: entry.runsConceded ?? 0,
        oversBowled: entry.overs ?? 0,
      };
    });
  }
  const recentPerformers = Object.keys(recentMatchStats)
    .map((id) => players[id])
    .filter((player): player is Player => Boolean(player))
    .sort((left, right) => {
      const leftStats = recentMatchStats[left.id];
      const rightStats = recentMatchStats[right.id];
      const impact = (stats: SocialPlayerStats) => stats.runs + stats.wickets * 22 - economy(stats) * (stats.oversBowled > 0 ? 1 : 0);
      return impact(rightStats) - impact(leftStats);
    });

  // Legacy event/opinion comments are intentionally disabled. All active
  // reactions must come from the structured catalogue below.
  if (legacyCommentsEnabled() && ["early_season", "mid_season", "late_season", "playoffs", "knocked_out"].includes(phaseContext.phase) && recent?.scorecard) {
    const userWon = recent.winner === team.id;
    const opponentId = recent.teamA === team.id ? recent.teamB : recent.teamA;
    const userScore = recent.teamA === team.id ? recent.scoreA : recent.scoreB;
    const opponentScore = recent.teamA === team.id ? recent.scoreB : recent.scoreA;
    const userBatting = recent.teamA === team.id ? recent.scorecard.inningsA.batting : recent.scorecard.inningsB.batting;
    const userBowling = recent.teamA === team.id ? recent.scorecard.inningsB.bowling : recent.scorecard.inningsA.bowling;
    const opponentBatting = recent.teamA === team.id ? recent.scorecard.inningsB.batting : recent.scorecard.inningsA.batting;
    const opponentBowling = recent.teamA === team.id ? recent.scorecard.inningsA.bowling : recent.scorecard.inningsB.bowling;
    const currentParticipantIds = new Set<string>([
      ...userBatting.map((entry) => entry.id),
      ...userBowling.map((entry) => entry.id),
    ].filter((id): id is string => Boolean(id)));
    const participantsFor = (fixture: SocialFixture): Set<string> => {
      if (!fixture.scorecard) return new Set<string>();
      const batting = fixture.teamA === team.id ? fixture.scorecard.inningsA.batting : fixture.scorecard.inningsB.batting;
      const bowling = fixture.teamA === team.id ? fixture.scorecard.inningsB.bowling : fixture.scorecard.inningsA.bowling;
      return new Set<string>([...batting, ...bowling].map((entry) => entry.id).filter((id): id is string => Boolean(id)));
    };
    const previousFixture = playedTeamFixtures
      .filter((fixture) => fixture.matchNumber < recent.matchNumber && fixture.scorecard)
      .sort((a, b) => b.matchNumber - a.matchNumber)[0];
    const previousParticipantIds = previousFixture ? participantsFor(previousFixture) : new Set<string>();
    const priorSeasonParticipantIds = new Set<string>(
      playedTeamFixtures
        .filter((fixture) => fixture.matchNumber < recent.matchNumber && fixture.scorecard)
        .flatMap((fixture) => Array.from(participantsFor(fixture))),
    );
    const battingPerformances = userBatting.filter((entry) => (
      (entry.balls ?? 0) > 0 && Boolean(players[entry.id] && isPrimaryBatter(players[entry.id]))
    ))
      .sort((a, b) => (b.runs ?? 0) - (a.runs ?? 0));
    const bowlingPerformances = userBowling.filter((entry) => (
      (entry.overs ?? 0) > 0 && Boolean(players[entry.id] && isPrimaryBowler(players[entry.id]))
    ))
      .sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.runsConceded ?? 0) - (b.runsConceded ?? 0));
    const topBat = battingPerformances[0];
    const secondBat = battingPerformances[1];
    const topBowler = bowlingPerformances[0];
    const economicalBowler = [...bowlingPerformances].sort((a, b) => (
      inningsEconomy(a.runsConceded ?? 0, a.overs ?? 0) - inningsEconomy(b.runsConceded ?? 0, b.overs ?? 0)
    ))[0];
    const expensiveBowler = [...bowlingPerformances].sort((a, b) => (
      inningsEconomy(b.runsConceded ?? 0, b.overs ?? 0) - inningsEconomy(a.runsConceded ?? 0, a.overs ?? 0)
    ))[0];
    const quietBat = [...battingPerformances].filter((entry) => (
      (entry.balls ?? 0) >= 8 && Boolean(players[entry.id] && isPrimaryBatter(players[entry.id]))
    ))
      .sort((a, b) => (a.runs ?? 0) - (b.runs ?? 0))[0];
    const seasonBat = [...squad].filter((player) => (playerStats[player.id]?.balls ?? 0) > 0)
      .sort((a, b) => (playerStats[b.id]?.runs ?? 0) - (playerStats[a.id]?.runs ?? 0))[0];
    const seasonBowler = [...squad].filter((player) => (playerStats[player.id]?.oversBowled ?? 0) > 0)
      .sort((a, b) => (playerStats[b.id]?.wickets ?? 0) - (playerStats[a.id]?.wickets ?? 0))[0];
    const wins = playedTeamFixtures.filter((fixture) => fixture.winner === team.id).length;
    const losses = playedTeamFixtures.filter((fixture) => Boolean(fixture.winner) && fixture.winner !== team.id).length;
    const reactions: Array<{ text: string; topic: SocialPostTopic; publishedAt?: string }> = [];
    const add = (text: string, topic: SocialPostTopic = "individual_match", publishedAt?: string) => reactions.push({ text, topic, publishedAt });
    add(`${userWon ? "That is a valuable win" : "That defeat hurts"} against ${opponentId}. ${team.shortName} now have ${wins} win${wins === 1 ? "" : "s"} and ${losses} loss${losses === 1 ? "" : "es"}.`, "team_form");
    if (userScore && opponentScore) add(`${team.shortName} made ${userScore.runs}/${userScore.wickets}, while ${opponentId} finished on ${opponentScore.runs}/${opponentScore.wickets}. The result reflects what actually happened, not pre-season expectations.`);
    if (topBat && (topBat.runs ?? 0) >= 25) {
      const name = players[topBat.id]?.name ?? "Our leading batter";
      const sr = (topBat.balls ?? 0) > 0 ? ((topBat.runs ?? 0) / (topBat.balls ?? 1) * 100).toFixed(1) : "0.0";
      add(`${name}'s ${topBat.runs ?? 0} from ${topBat.balls ?? 0} balls at a strike rate of ${sr} was ${userWon ? "a major part of the win" : "one of the few positives in the defeat"}.`);
    }
    if (secondBat && (secondBat.runs ?? 0) >= 30) add(`${players[secondBat.id]?.name ?? "Another batter"} also contributed ${secondBat.runs} from ${secondBat.balls} balls. That support mattered alongside the leading score.`);
    if (topBowler && (topBowler.wickets ?? 0) >= 2) add(`${players[topBowler.id]?.name ?? "Our leading bowler"} led the attack with ${topBowler.wickets}/${topBowler.runsConceded}. That is the bowling performance supporters should be discussing.`);
    if (economicalBowler && (economicalBowler.overs ?? 0) >= 3 && inningsEconomy(economicalBowler.runsConceded ?? 0, economicalBowler.overs ?? 0) <= 7.5) {
      const econ = inningsEconomy(economicalBowler.runsConceded ?? 0, economicalBowler.overs ?? 0).toFixed(1);
      add(`${players[economicalBowler.id]?.name ?? "The most economical bowler"} conceded ${economicalBowler.runsConceded} in ${economicalBowler.overs} overs—an economy of ${econ}. That spell gave the attack control.`);
    }
    if (expensiveBowler && (expensiveBowler.overs ?? 0) >= 2 && inningsEconomy(expensiveBowler.runsConceded ?? 0, expensiveBowler.overs ?? 0) >= 11) add(`${players[expensiveBowler.id]?.name ?? "One bowler"} went for ${expensiveBowler.runsConceded} in ${expensiveBowler.overs} overs. The role and matchups need reviewing before the next game.`);
    if (quietBat && (quietBat.runs ?? 0) <= 15) add(`${players[quietBat.id]?.name ?? "One batter"} managed ${quietBat.runs} from ${quietBat.balls} balls. It is fair for supporters to expect a stronger contribution next time.`);
    if (seasonBat) {
      const stats = playerStats[seasonBat.id];
      add(`${seasonBat.name} currently leads ${team.shortName}'s season scoring with ${stats.runs} runs from ${stats.matches} match${stats.matches === 1 ? "" : "es"}.`, "team_form");
    }
    if (seasonBowler) {
      const stats = playerStats[seasonBowler.id];
      add(`${seasonBowler.name} is the team's leading wicket-taker so far with ${stats.wickets} wicket${stats.wickets === 1 ? "" : "s"}.`, "team_form");
    }
    if (isCloseFixture(recent)) add(`That match went deep enough for small moments to decide it. ${team.shortName} and ${opponentId} were still under pressure at the end.`, "clutch");
    if (phaseContext.phase === "knocked_out") {
      const stageName = recent.stage === "eliminator"
        ? "the Eliminator"
        : recent.stage === "qualifier2"
          ? "Qualifier 2"
          : recent.stage === "final"
            ? "the Final"
            : "the league phase";
      const scoreDetail = userScore && opponentScore
        ? ` We made ${userScore.runs}/${userScore.wickets} and ${opponentId} made ${opponentScore.runs}/${opponentScore.wickets}.`
        : "";
      const eliminationLead = recent.stage
        ? `${team.shortName} have been knocked out by ${opponentId} in ${stageName}.`
        : `${team.shortName} have been eliminated at the end of the league phase after today's match against ${opponentId}.`;
      add(
        `${eliminationLead}${scoreDetail} That is the result ending our season today.`,
        "team_form",
        recent.date ?? props.currentDate,
      );
      add(`${team.shortName}'s season is over after ${wins} win${wins === 1 ? "" : "s"} and ${losses} loss${losses === 1 ? "" : "es"}. Any review now has to be based on the players who actually appeared this season.`, "team_form", recent.date ?? props.currentDate);
    }

    // An ex-player reaction requires all three facts: the player previously
    // represented this club, played for today's opponent, and did something
    // notable in this actual match.
    const opponentBattingById = new Map(opponentBatting.map((entry) => [entry.id, entry]));
    const opponentBowlingById = new Map(opponentBowling.map((entry) => [entry.id, entry]));
    const opponentParticipantIds = new Set<string>([
      ...opponentBatting.map((entry) => entry.id),
      ...opponentBowling.map((entry) => entry.id),
    ].filter((id): id is string => Boolean(id)));
    Array.from(opponentParticipantIds).forEach((playerId) => {
      const formerPlayer = players[playerId];
      if (!formerPlayer || formerPlayer.currentTeamId !== opponentId) return;
      const previouslyRepresentedClub = formerPlayer.iplHistory.some((entry) => (
        entry.teamId === team.id && entry.teamId !== formerPlayer.currentTeamId
      ));
      if (!previouslyRepresentedClub) return;
      const batting = opponentBattingById.get(playerId);
      const bowling = opponentBowlingById.get(playerId);
      if ((batting?.runs ?? 0) >= 40) {
        add(`${formerPlayer.name}, a former ${team.shortName} player, actually scored ${batting?.runs ?? 0} from ${batting?.balls ?? 0} balls against us today. That is the kind of ex-player performance supporters are entitled to discuss.`, "ex_player");
      } else if ((bowling?.wickets ?? 0) >= 2) {
        add(`${formerPlayer.name}, who previously represented ${team.shortName}, actually took ${bowling?.wickets ?? 0}/${bowling?.runsConceded ?? 0} against us today. This one genuinely was an ex-player influencing the match.`, "ex_player");
      }
    });
    if (playedTeamFixtures.length <= 4) {
      add(`${playedTeamFixtures.length} match${playedTeamFixtures.length === 1 ? "" : "es"} is still a small sample, so selection debates should use the evidence without pretending the season is already settled.`, "team_form");
    }

    const opinionSeed = recent.matchNumber * 31 + (userWon ? 11 : 5);
    const addOpinions = (trigger: SocialOpinionTrigger, player: Player | undefined, alternative: Player | undefined, count = 2) => {
      if (!player && trigger !== "selection_patience" && trigger !== "promote_bench") return;
      const available = SOCIAL_OPINION_TEMPLATES.filter((template) => template.trigger === trigger);
      for (let offset = 0; offset < Math.min(count, available.length); offset += 1) {
        const template = available[(opinionSeed + offset * 7 + (player?.id.length ?? 0)) % available.length];
        add(
          template.text
            .replaceAll("{player}", player?.name ?? "this player")
            .replaceAll("{alternative}", alternative?.name ?? "a bench option"),
          trigger.includes("bowler") || trigger === "match_bowling" ? "individual_match" : "team_form",
        );
      }
    };
    // Ordinary form comments must concern somebody who actually played in the
    // latest match. Selection changes receive their own explicit reactions.
    const seasonBatters = squad.filter((player) => (
      currentParticipantIds.has(player.id)
      && isPrimaryBatter(player)
      && (playerStats[player.id]?.balls ?? 0) > 0
    ));
    const seasonBowlers = squad.filter((player) => (
      currentParticipantIds.has(player.id)
      && isPrimaryBowler(player)
      && (playerStats[player.id]?.oversBowled ?? 0) > 0
    ));
    const poorBatters = seasonBatters.filter((player) => {
      const stats = playerStats[player.id];
      const average = stats.runs / Math.max(1, stats.matches);
      const strikeRate = stats.runs / Math.max(1, stats.balls) * 100;
      return stats.matches >= 2 && (average < 22 || (stats.balls >= 30 && strikeRate < 115));
    }).sort((a, b) => battingAverage(playerStats[a.id]) - battingAverage(playerStats[b.id]));
    const poorBowlers = seasonBowlers.filter((player) => {
      const stats = playerStats[player.id];
      return stats.oversBowled >= 6 && economy(stats) > 10.5 && stats.wickets < Math.max(2, stats.matches);
    }).sort((a, b) => economy(playerStats[b.id]) - economy(playerStats[a.id]));
    const strongBatters = seasonBatters.filter((player) => {
      const stats = playerStats[player.id];
      return stats.runs >= 80 && (battingAverage(stats) >= 35 || stats.runs / Math.max(1, stats.balls) * 100 >= 145);
    }).sort((a, b) => (playerStats[b.id]?.runs ?? 0) - (playerStats[a.id]?.runs ?? 0));
    const strongBowlers = seasonBowlers.filter((player) => {
      const stats = playerStats[player.id];
      return stats.wickets >= 3 && economy(stats) <= 9;
    }).sort((a, b) => (playerStats[b.id]?.wickets ?? 0) - (playerStats[a.id]?.wickets ?? 0));

    // Auction value is assessed only after a meaningful, phase-sensitive
    // sample and every claim prints the statistics that triggered it.
    const minimumPriceSample = phaseContext.phase === "early_season" ? 2
      : phaseContext.phase === "mid_season" ? 4
        : 6;
    const priceReactions: Array<{ player: Player; price: number; text: string }> = [];
    pricedPlayers.forEach((player) => {
      const price = latestPrice(player);
      const stats = playerStats[player.id];
      if (price === undefined || !stats || stats.matches < minimumPriceSample) return;
      if (isPrimaryBatter(player) && stats.balls >= minimumPriceSample * 10) {
        const average = stats.runs / Math.max(1, stats.matches);
        const strikeRate = stats.runs / Math.max(1, stats.balls) * 100;
        const strong = average >= 35 && strikeRate >= 135;
        const poor = average < 22 || strikeRate < 115;
        if (price >= 800 && strong) {
          priceReactions.push({ player, price, text: `${player.name} cost ${formatAuctionPrice(price)}, but ${stats.runs} runs at ${average.toFixed(1)} per match and a ${strikeRate.toFixed(1)} strike rate is backing up that investment.` });
        } else if (price >= 800 && poor) {
          priceReactions.push({ player, price, text: `${formatAuctionPrice(price)} created major expectations for ${player.name}. After ${stats.matches} matches, ${stats.runs} runs at ${average.toFixed(1)} per match and a ${strikeRate.toFixed(1)} strike rate is not enough for that price.` });
        } else if (price <= 300 && strong) {
          priceReactions.push({ player, price, text: `${player.name} is outperforming a ${formatAuctionPrice(price)} fee: ${stats.runs} runs at ${average.toFixed(1)} per match with a ${strikeRate.toFixed(1)} strike rate looks like genuine auction value.` });
        }
      } else if (isPrimaryBowler(player) && stats.oversBowled >= minimumPriceSample * 2) {
        const bowlingEconomy = economy(stats);
        const wicketsPerMatch = stats.wickets / Math.max(1, stats.matches);
        const strong = wicketsPerMatch >= 1 && bowlingEconomy <= 8.5;
        const poor = wicketsPerMatch < 0.5 || bowlingEconomy >= 10;
        if (price >= 800 && strong) {
          priceReactions.push({ player, price, text: `${player.name}'s ${formatAuctionPrice(price)} fee is being justified by ${stats.wickets} wickets in ${stats.matches} matches at an economy of ${bowlingEconomy.toFixed(1)}.` });
        } else if (price >= 800 && poor) {
          priceReactions.push({ player, price, text: `${player.name} cost ${formatAuctionPrice(price)}, so ${stats.wickets} wickets in ${stats.matches} matches at an economy of ${bowlingEconomy.toFixed(1)} is a fair reason for supporters to expect more.` });
        } else if (price <= 300 && strong) {
          priceReactions.push({ player, price, text: `${stats.wickets} wickets at an economy of ${bowlingEconomy.toFixed(1)} makes ${player.name} outstanding value at ${formatAuctionPrice(price)}.` });
        }
      }
    });
    pricedPlayers.forEach((player) => {
      const price = latestPrice(player);
      if (price === undefined || priceReactions.some((reaction) => reaction.player.id === player.id)) return;
      const batting = userBatting.find((entry) => entry.id === player.id);
      const bowling = userBowling.find((entry) => entry.id === player.id);
      if (isPrimaryBatter(player) && batting && (batting.balls ?? 0) > 0) {
        const runs = batting.runs ?? 0;
        const balls = batting.balls ?? 0;
        const strikeRate = runs / Math.max(1, balls) * 100;
        const exceptional = runs >= 80 || (runs >= 65 && strikeRate >= 145);
        const disastrous = runs <= 10 && balls >= 8;
        if (price >= 800 && exceptional) {
          priceReactions.push({ player, price, text: `${player.name} looked worth the ${formatAuctionPrice(price)} fee today: ${runs} from ${balls} at a ${strikeRate.toFixed(1)} strike rate is a premium performance.` });
        } else if (price >= 800 && disastrous) {
          priceReactions.push({ player, price, text: `${player.name}'s ${formatAuctionPrice(price)} fee brings scrutiny after ${runs} from ${balls} today. One innings does not define the signing, but that performance was well below premium expectations.` });
        } else if (price <= 300 && exceptional) {
          priceReactions.push({ player, price, text: `${runs} from ${balls} makes ${player.name}'s ${formatAuctionPrice(price)} price look exceptional value after today's match.` });
        }
      } else if (isPrimaryBowler(player) && bowling && (bowling.overs ?? 0) > 0) {
        const wicketsTaken = bowling.wickets ?? 0;
        const oversBowled = bowling.overs ?? 0;
        const spellEconomy = inningsEconomy(bowling.runsConceded ?? 0, oversBowled);
        const exceptional = wicketsTaken >= 3 && spellEconomy <= 8.5;
        const disastrous = oversBowled >= 3 && wicketsTaken === 0 && spellEconomy >= 11.5;
        if (price >= 800 && exceptional) {
          priceReactions.push({ player, price, text: `${player.name} delivered a premium spell for a premium ${formatAuctionPrice(price)} fee: ${wicketsTaken}/${bowling.runsConceded} at ${spellEconomy.toFixed(1)} economy.` });
        } else if (price >= 800 && disastrous) {
          priceReactions.push({ player, price, text: `${formatAuctionPrice(price)} means ${player.name}'s ${wicketsTaken}/${bowling.runsConceded} from ${oversBowled} overs will be criticised. That was far below the expected impact.` });
        } else if (price <= 300 && exceptional) {
          priceReactions.push({ player, price, text: `${player.name}'s ${wicketsTaken}/${bowling.runsConceded} makes a ${formatAuctionPrice(price)} fee look like outstanding value today.` });
        }
      }
    });
    priceReactions
      .sort((left, right) => right.price - left.price || left.player.name.localeCompare(right.player.name))
      .slice(0, 3)
      .forEach((reaction) => add(reaction.text, "price_tag", recent.date ?? props.currentDate));
    const bestBenchAlternative = (player?: Player) => bench
      .filter((candidate) => player ? (
        player.currentBatting >= player.currentBowling
          ? candidate.currentBatting >= 68
          : candidate.currentBowling >= 68
      ) : true)
      .sort((a, b) => playerRating(b) - playerRating(a))[0];
    poorBatters.slice(0, 2).forEach((player) => {
      const alternative = bestBenchAlternative(player);
      addOpinions("drop_batter", player, alternative, playerRating(player) >= 82 ? 1 : 3);
      if (playerRating(player) >= 80 || (player.reputation ?? 0) >= 8) addOpinions("back_batter", player, alternative, 2);
      if (alternative) addOpinions("promote_bench", player, alternative, 1);
    });
    poorBowlers.slice(0, 2).forEach((player) => {
      const alternative = bestBenchAlternative(player);
      addOpinions("drop_bowler", player, alternative, playerRating(player) >= 82 ? 1 : 3);
      if (playerRating(player) >= 80 || (player.reputation ?? 0) >= 8) addOpinions("back_bowler", player, alternative, 2);
      if (alternative) addOpinions("promote_bench", player, alternative, 1);
    });
    strongBatters.slice(0, 2).forEach((player) => addOpinions("praise_batter", player, undefined, 2));
    strongBowlers.slice(0, 2).forEach((player) => addOpinions("praise_bowler", player, undefined, 2));
    if (topBat && (topBat.runs ?? 0) >= 40 && players[topBat.id] && isPrimaryBatter(players[topBat.id])) {
      addOpinions("match_batting", players[topBat.id], undefined, 2);
    }
    if (topBowler && (topBowler.wickets ?? 0) >= 2 && players[topBowler.id] && isPrimaryBowler(players[topBowler.id])) {
      addOpinions("match_bowling", players[topBowler.id], undefined, 2);
    }

    const droppedPlayers = Array.from(previousParticipantIds)
      .filter((id) => !currentParticipantIds.has(id))
      .map((id) => players[id])
      .filter((player): player is Player => Boolean(player));
    droppedPlayers.forEach((player) => {
      const stats = playerStats[player.id];
      if (!stats || stats.matches < 2) return;
      const poorBattingRun = isPrimaryBatter(player) && (
        stats.runs / Math.max(1, stats.matches) < 22
        || (stats.balls >= 30 && stats.runs / Math.max(1, stats.balls) * 100 < 115)
      );
      const poorBowlingRun = isPrimaryBowler(player)
        && stats.oversBowled >= 6
        && economy(stats) > 10.5
        && stats.wickets < Math.max(2, stats.matches);
      if (poorBattingRun) {
        add(`${player.name} has finally been left out after that poor run with the bat. It is a big selection call, but the recent returns made a change understandable.`, "team_form");
      } else if (poorBowlingRun) {
        add(`${player.name} has been dropped after a difficult run with the ball. The attack needed a change, and now the replacement has to justify it.`, "team_form");
      }
    });

    if (previousFixture) {
      const firstSeasonAppearances = Array.from(currentParticipantIds)
        .filter((id) => !priorSeasonParticipantIds.has(id))
        .map((id) => players[id])
        .filter((player): player is Player => Boolean(player));
      firstSeasonAppearances.slice(0, 2).forEach((player) => {
        add(`${player.name} has come into the XI for a first appearance of the season. Fresh opportunity now—supporters will be watching how ${isPrimaryBowler(player) ? "the bowling role" : "the batting role"} is used.`, "team_form");
      });
    }
    // Build at most one club-history reaction for each distinct match. This
    // gives the feed a season-long timeline instead of three legend references
    // all prompted by today's innings.
    const chronologicalFixtures = playedTeamFixtures
      .filter((fixture) => Boolean(fixture.winner && fixture.scorecard))
      .sort((a, b) => a.matchNumber - b.matchNumber);
    chronologicalFixtures.forEach((fixture, fixtureIndex) => {
      if (!fixture.scorecard) return;
      const fixtureOpponent = fixture.teamA === team.id ? fixture.teamB : fixture.teamA;
      const fixtureScore = fixture.teamA === team.id ? fixture.scoreA : fixture.scoreB;
      const fixtureOpponentScore = fixture.teamA === team.id ? fixture.scoreB : fixture.scoreA;
      const resultWasWin = fixture.winner === team.id;
      const fixtureDate = fixture.date ?? (fixture.id === recent.id ? props.currentDate : undefined);
      if (!fixtureDate) return;
      const fixtureBatting = fixture.teamA === team.id ? fixture.scorecard.inningsA.batting : fixture.scorecard.inningsB.batting;
      const fixtureBowling = fixture.teamA === team.id ? fixture.scorecard.inningsB.bowling : fixture.scorecard.inningsA.bowling;
      const historyBat = [...fixtureBatting]
        .filter((entry) => Boolean(players[entry.id] && isPrimaryBatter(players[entry.id])))
        .sort((a, b) => (b.runs ?? 0) - (a.runs ?? 0))[0];
      const historyBowler = [...fixtureBowling]
        .filter((entry) => Boolean(players[entry.id] && isPrimaryBowler(players[entry.id])))
        .sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.runsConceded ?? 0) - (b.runsConceded ?? 0))[0];
      const allRoundPerformances = fixtureBatting
        .map((battingEntry) => {
          const player = players[battingEntry.id];
          const bowlingEntry = fixtureBowling.find((entry) => entry.id === battingEntry.id);
          if (!player || player.role !== "All-Rounder" || !bowlingEntry) return null;
          return { name: player.name, runs: battingEntry.runs ?? 0, wickets: bowlingEntry.wickets ?? 0 };
        })
        .filter((performance): performance is { name: string; runs: number; wickets: number } => Boolean(performance))
        .sort((a, b) => (b.runs + b.wickets * 22) - (a.runs + a.wickets * 22));
      if (fixture.id !== recent.id) {
        if (fixtureScore && fixtureOpponentScore) {
          add(
            `${resultWasWin ? "A win" : "A defeat"} against ${fixtureOpponent}: ${team.shortName} made ${fixtureScore.runs}/${fixtureScore.wickets} and ${fixtureOpponent} made ${fixtureOpponentScore.runs}/${fixtureOpponentScore.wickets}.`,
            "individual_match",
            fixtureDate,
          );
        }
        const standoutBat = [...fixtureBatting]
          .filter((entry) => (entry.runs ?? 0) >= 40 && Boolean(players[entry.id] && isPrimaryBatter(players[entry.id])))
          .sort((a, b) => (b.runs ?? 0) - (a.runs ?? 0))[0];
        const standoutBowler = [...fixtureBowling]
          .filter((entry) => (entry.wickets ?? 0) >= 2 && Boolean(players[entry.id] && isPrimaryBowler(players[entry.id])))
          .sort((a, b) => (b.wickets ?? 0) - (a.wickets ?? 0) || (a.runsConceded ?? 0) - (b.runsConceded ?? 0))[0];
        if (standoutBat) {
          add(`${players[standoutBat.id].name}'s ${standoutBat.runs} from ${standoutBat.balls} was the batting performance worth discussing against ${fixtureOpponent}.`, "individual_match", fixtureDate);
        }
        if (standoutBowler) {
          add(`${players[standoutBowler.id].name} took ${standoutBowler.wickets}/${standoutBowler.runsConceded} against ${fixtureOpponent}. That spell earned a reaction on the day it happened.`, "individual_match", fixtureDate);
        }
      }
      let streak = 0;
      for (let index = fixtureIndex; index >= 0; index -= 1) {
        if ((chronologicalFixtures[index].winner === team.id) !== resultWasWin) break;
        streak += 1;
      }
      const comments = getTriggeredTeamSocialComments(team.id, {
        won: resultWasWin,
        opponent: fixtureOpponent,
        score: fixtureScore?.runs ?? 0,
        wickets: fixtureScore?.wickets ?? 0,
        chased: fixture.teamB === team.id,
        closeMatch: isCloseFixture(fixture),
        consecutiveWins: resultWasWin ? streak : 0,
        consecutiveLosses: resultWasWin ? 0 : streak,
        stage: fixture.stage,
        battingPerformance: historyBat ? {
          name: players[historyBat.id].name,
          runs: historyBat.runs ?? 0,
          balls: historyBat.balls ?? 0,
        } : undefined,
        bowlingPerformance: historyBowler ? {
          name: players[historyBowler.id].name,
          wickets: historyBowler.wickets ?? 0,
          runsConceded: historyBowler.runsConceded ?? 0,
          overs: historyBowler.overs ?? 0,
        } : undefined,
        allRoundPerformance: allRoundPerformances[0],
        seed: fixture.matchNumber * 31 + (resultWasWin ? 11 : 5),
      });
      comments.forEach((comment) => add(comment, "team_form", fixtureDate));
    });
    return {
      phase: phaseContext.phase,
      label: phaseContext.label,
      posts: sortPostsChronologically(reactions.map((reaction, index) => ({
        id: `event_${recent.id}_${index}`,
        username: `Fan ${recent.matchNumber * 20 + index + 1}`,
        comment: reaction.text,
        topic: reaction.topic,
        tag: reaction.topic.replaceAll("_", " "),
        publishedAt: reaction.publishedAt ?? recent.date ?? props.currentDate,
      }))),
    };
  }

  const pools: Record<SocialPostTopic, Player[]> = {
    post_auction: squad, pre_season: squad, early_season: selected, mid_season: selected,
    late_season: selected, playoffs: selected, knocked_out: squad, next_season: squad,
    individual_match: recentPerformers, role_misuse: selected,
    team_form: underperformers.length ? underperformers : selected, yoy_comparison: [],
    ex_player: [], price_tag: pricedPlayers, youngsters: breakoutCandidates,
    impact_sub: impactPlayers, captaincy: captain ? [captain] : [], venue: selected,
    veteran_vs_youngster: veterans.concat(youngsters), clutch: recentPerformers, balance: selected,
  };
  const topicEligible = (topic: SocialPostTopic) => {
    if (topic === phaseContext.phase) return true;
    if (topic === "individual_match") return recentPerformers.length > 0;
    if (topic === "role_misuse" || topic === "balance") return selected.length === 11;
    if (topic === "team_form") return playedTeamFixtures.length >= 2;
    if (topic === "yoy_comparison") return false;
    // Generic ex-player templates contain claims that cannot be verified from
    // this context. Verified reactions are built from scorecards above.
    if (topic === "ex_player") return false;
    if (topic === "price_tag") return pricedPlayers.length > 0;
    if (topic === "youngsters") return breakoutCandidates.length > 0;
    if (topic === "impact_sub") return impactPlayers.length > 0;
    if (topic === "captaincy") return Boolean(captain && recent);
    if (topic === "venue") return Boolean(recent);
    if (topic === "veteran_vs_youngster") return veterans.length > 0 && youngsters.length > 0;
    if (topic === "clutch") return closeRecentMatch && recentPerformers.length > 0;
    return false;
  };
  const isTrainingComment = (text: string) => /\b(training|practice|nets?|net sessions?|practice drills?|intra-squad)\b/i.test(text);
  const referencesUnsupportedFeature = (text: string) => /\b(injur(?:y|ies|ed)|fitness test|medical replacement|concussion substitute)\b/i.test(text);
  const isUnverifiedPreSeasonClaim = (text: string) => (
    phaseContext.phase === "pre_season"
    && /\b(pre-season form|looks? (intense|sharp|fit|lethal|settled|unplayable|in unbelievable touch)|camp|fitness levels?|interviews?|media day|no injury|arrived early|acclimatized|dressing room|coaching staff|tactical meetings?|preparation has been|squad bond)\b/i.test(text)
  );
  const standingsPoints = new Map<string, number>();
  fixtures.forEach((f) => {
    if (f.played && f.winner) {
      standingsPoints.set(f.winner, (standingsPoints.get(f.winner) ?? 0) + 2);
      const loser = f.winner === f.teamA ? f.teamB : f.teamA;
      standingsPoints.set(loser, standingsPoints.get(loser) ?? 0);
    }
  });
  const sortedTeams = Array.from(standingsPoints.entries())
    .sort((a, b) => b[1] - a[1]);
  const hasStandings = sortedTeams.length > 0;
  const teamPoints = standingsPoints.get(team.id);
  const tiedOnPoints = teamPoints === undefined ? 0 : sortedTeams.filter(([, points]) => points === teamPoints).length;
  // NRR is not available here, so a points tie has no provable rank. Exact
  // table-position comments wait until the position is unambiguous or the
  // playoff bracket itself proves qualification/seeding.
  const teamRank = teamPoints === undefined || tiedOnPoints !== 1
    ? 0
    : sortedTeams.filter(([, points]) => points > teamPoints).length + 1;

  const requirementIsSatisfied = (
    requirement: string,
    template: (typeof SOCIAL_COMMENTS)[number],
    subject: Player,
    stats: SocialPlayerStats | undefined,
  ): boolean => {
    const currentEntry = (subject.iplHistory ?? []).find((entry) => entry.season === String(props.currentSeason) && entry.teamId === team.id && entry.price > 0);
    const previousEntry = (subject.iplHistory ?? []).find((entry) => entry.season === String(props.currentSeason - 1));
    const price = currentEntry?.price;
    const recentStats = recentMatchStats[subject.id];
    const isBatter = subject.currentBatting >= subject.currentBowling;
    const recentWon = lastTeamResult === "W";
    const recentLost = lastTeamResult === "L";
    const recentWasAway = Boolean(recent && recent.teamA !== team.id);
    const isPlayoffMatch = Boolean(recent?.stage && ["qualifier1", "eliminator", "qualifier2", "final"].includes(recent.stage));
    const isFinal = recent?.stage === "final";
    const playoffFixtureExists = fixtures.some((fixture) => Boolean(fixture.stage) && (fixture.teamA === team.id || fixture.teamB === team.id));
    const qualifierOneExists = fixtures.some((fixture) => fixture.stage === "qualifier1" && (fixture.teamA === team.id || fixture.teamB === team.id));
    const teamQualified = playoffFixtureExists || (hasStandings && teamRank >= 1 && teamRank <= 4 && playedTeamFixtures.length >= 10);
    const teamTopTwo = qualifierOneExists || (hasStandings && teamRank >= 1 && teamRank <= 2 && playedTeamFixtures.length >= 10);
    const eliminated = phaseContext.phase === "knocked_out" || (playedTeamFixtures.length >= 14 && hasStandings && teamRank > 4);
    const recentTeamScore = recent?.teamA === team.id ? recent.scoreA : recent?.scoreB;
    const defendedLowTotal = Boolean(recentWon && recent?.winner === team.id && recentTeamScore && recentTeamScore.runs <= 160 && recentReachedFinalOver);
    const recentImpactIds = new Set([
      ...impactPlayers.map((player) => player.id),
      ...(recent?.simulation?.impactDecisions ?? []).filter((decision) => decision.teamId === team.id && decision.used && decision.incomingPlayerId).map((decision) => decision.incomingPlayerId as string),
    ]);
    const battingLineup = battingFirstXI.length ? battingFirstXI : bowlingFirstXI;
    const lineupIndex = battingLineup.indexOf(subject.id);
    const playerOvers = recent?.simulation?.innings
      .flatMap((innings) => innings.oversDetail)
      .filter((over) => over.bowlerId === subject.id)
      .map((over) => over.number) ?? [];
    const goodPerformance = passesPerformanceEvidence(stats, isBatter, "positive", performanceScope(template.topic));
    const badPerformance = passesPerformanceEvidence(stats, isBatter, "negative", performanceScope(template.topic));
    const validatorPasses = !template.validatePerformance || template.validatePerformance(stats ?? {});

    const priceMatch = /^price\s*(<=|>=)\s*(\d+)\s+lakhs$/i.exec(requirement);
    if (priceMatch) return price !== undefined && (priceMatch[1] === "<=" ? price <= Number(priceMatch[2]) : price >= Number(priceMatch[2]));
    const boughtPerformance = /^bought for price\s*(<=|>=)\s*(\d+)\s+lakhs AND (played well|underperformed)(?: early| mid season)?$/i.exec(requirement);
    if (boughtPerformance) {
      if (price === undefined) return false;
      const pricePasses = boughtPerformance[1] === "<=" ? price <= Number(boughtPerformance[2]) : price >= Number(boughtPerformance[2]);
      return pricePasses && validatorPasses && (boughtPerformance[3].toLowerCase() === "played well" ? goodPerformance : badPerformance);
    }
    const eliminatedPrice = /^team is eliminated AND bought for price\s*(<=|>=)\s*(\d+)\s+lakhs$/i.exec(requirement);
    if (eliminatedPrice) return eliminated && price !== undefined && (eliminatedPrice[1] === "<=" ? price <= Number(eliminatedPrice[2]) : price >= Number(eliminatedPrice[2]));

    switch (requirement) {
      case "bought in current auction": return Boolean(currentEntry && !subject.isRetained && previousEntry?.teamId !== team.id);
      case "player was retained prior to the auction": return subject.isRetained === true;
      case "player was retained as an uncapped retention": return subject.isRetained === true && !subject.isCapped;
      case "current auction entry has isRtm = true": return currentEntry?.isRtm === true;
      case "player was with current team last season AND now belongs to another team":
      case "player was with current team last season AND now belongs to rival team": return previousEntry?.teamId === team.id && subject.currentTeamId !== team.id;
      case "auction complete": return phaseContext.phase === "post_auction";
      case "auction complete AND squad count < 20": return phaseContext.phase === "post_auction" && squad.length < 20;
      case "auction complete AND remaining purse <= 100 lakhs":
      case "auction complete AND remaining purse >= 500 lakhs":
      case "auction complete AND remaining purse <= 200 lakhs": return false;
      case "player appeared in the latest match": return Boolean(recentStats?.matches);
      case "player played in early season match": return phaseContext.phase === "early_season" && Boolean(recentStats?.matches);
      case "player played in mid season match": return phaseContext.phase === "mid_season" && Boolean(recentStats?.matches);
      case "player played in do or die match": return ["late_season", "playoffs", "knocked_out"].includes(phaseContext.phase) && Boolean(recentStats?.matches);
      case "performance met the relevant batting or bowling threshold": return validatorPasses && goodPerformance;
      case "team lost the latest match":
      case "team lost recent match":
      case "team lost recent mid season match": return recentLost;
      case "team won recent match":
      case "team won recent mid season match": return recentWon;
      case "team lost the immediately previous match": return teamResults.at(-2) === "L";
      case "team won first two matches": return teamResults.length >= 2 && teamResults.slice(0, 2).every((result) => result === "W");
      case "team lost first two matches": return teamResults.length >= 2 && teamResults.slice(0, 2).every((result) => result === "L");
      case "team won first three matches": return teamResults.length >= 3 && teamResults.slice(0, 3).every((result) => result === "W");
      case "team has 1 win 1 loss": return teamWins === 1 && teamLosses === 1;
      case "team on 3-match winning streak mid season": return phaseContext.phase === "mid_season" && recentWon && currentResultStreak >= 3;
      case "team on 3-match losing streak mid season": return phaseContext.phase === "mid_season" && recentLost && currentResultStreak >= 3;
      case "team in top 2 mid season": return phaseContext.phase === "mid_season" && teamRank >= 1 && teamRank <= 2;
      case "team in top 4 mid season": return phaseContext.phase === "mid_season" && teamRank >= 1 && teamRank <= 4;
      case "team in bottom 4 mid season": return phaseContext.phase === "mid_season" && teamRank >= 7;
      case "team is top of the table": return hasStandings && teamRank === 1;
      case "team won recent away match": return recentWon && recentWasAway;
      case "team won the latest away match and the match venue is recorded": return recentWon && recentWasAway && Boolean(recent?.simulation?.conditions.stadiumName);
      case "team has low net run rate": return false;
      case "team qualified for top 4": return teamQualified;
      case "team qualified in top 2": return teamTopTwo;
      case "team eliminated from playoff race":
      case "team is eliminated": return eliminated;
      case "team completed late comeback to qualify for top 4": return teamQualified && teamResults.slice(-4).every((result) => result === "W") && teamResults.slice(0, -4).filter((result) => result === "L").length >= 4;
      case "team lost do or die match": return recentLost && ["late_season", "knocked_out", "playoffs"].includes(phaseContext.phase);
      case "team is playing in playoffs": return phaseContext.phase === "playoffs" || isPlayoffMatch;
      case "team is playing in final": return isFinal;
      case "team won the final": return isFinal && recentWon;
      case "team lost the final": return isFinal && recentLost;
      case "won match in last over":
      case "won match in last over mid season":
      case "won match in last over in do or die match": return recentWon && recentReachedFinalOver;
      case "lost match in last over":
      case "lost match in last over mid season":
      case "lost match in last over in do or die match": return recentLost && recentReachedFinalOver;
      case "match went to last over in playoffs": return isPlayoffMatch && recentReachedFinalOver;
      case "won match in close finish":
      case "won match in close finish mid season":
      case "won match in close finish in do or die match": return recentWon && closeRecentMatch;
      case "defended low total in last over":
      case "defended low total in last over mid season":
      case "defended low total in last over in do or die match": return defendedLowTotal;
      case "playoff match went to super over": return isPlayoffMatch && recent?.simulation?.superOver?.played === true;
      case "current_team home ground matches venue": return !recent || recent.simulation?.conditions.stadiumName === team.homeGround;
      case "squad contains veteran and youngster": return veterans.length > 0 && youngsters.length > 0;
      case "squad age profile is old": return squad.length > 0 && squad.reduce((sum, player) => sum + player.age, 0) / squad.length >= 30;
      case "player is captain of current_team":
      case "player exhibits captaincy role": return subject.id === captain?.id;
      case "player is uncapped domestic player": return subject.nationality === "Indian" && !subject.isCapped;
      case "player set for debut": return subject.iplStats.matches === 0 && selectedIds.has(subject.id);
      case "player came in as impact sub":
      case "player came in as impact sub mid season":
      case "player came in as impact sub in do or die match":
      case "player was impact sub in playoff match": return recentImpactIds.has(subject.id);
      case "player is emerging player candidate": return breakoutCandidates.some((candidate) => candidate.id === subject.id);
      case "player won MVP or player is top performer": {
        if (recent?.simulation?.playerOfTheMatchId === subject.id) return true;
        const teamTopScore = Math.max(0, ...Object.values(playerStats).map((entry) => entry.runs));
        const teamTopWickets = Math.max(0, ...Object.values(playerStats).map((entry) => entry.wickets));
        return stats !== undefined && (stats.runs === teamTopScore || stats.wickets === teamTopWickets);
      }
      case "player carried team into top 4 AND team qualified": {
        if (!teamQualified || !stats) return false;
        const squadStats = squad.map((player) => playerStats[player.id]).filter((entry): entry is SocialPlayerStats => Boolean(entry));
        return stats.runs === Math.max(0, ...squadStats.map((entry) => entry.runs)) || stats.wickets === Math.max(0, ...squadStats.map((entry) => entry.wickets));
      }
      case "player assigned outside primary batting position": return lineupIndex >= 0 && !positionSuitability(subject, battingLineup).isSuitable;
      case "player assigned finisher role": return lineupIndex >= 4 && Boolean(subject.isFinisher || subject.hasBattedAt6 || subject.hasBattedAt7);
      case "player assigned opening slot": return lineupIndex >= 0 && lineupIndex <= 1;
      case "player assigned top-order slot": return lineupIndex >= 0 && lineupIndex <= 2;
      case "player assigned middle-order position": return lineupIndex >= 2 && lineupIndex <= 5;
      case "player assigned designated role": return selectedIds.has(subject.id);
      case "player assigned anchor role": return lineupIndex >= 1 && lineupIndex <= 3 && Boolean(subject.hasBattedAt3 || subject.hasBattedAt4);
      case "player assigned secondary bowler role": return subject.role === "All-Rounder" && subject.currentBowling >= 68;
      case "player assigned enforcer role": return lineupIndex >= 2 && lineupIndex <= 5 && subject.currentBatting >= 78;
      case "player used purely as late-overs bowler": return playerOvers.length > 0 && playerOvers.every((over) => over >= 16);
      case "player held back for late overs": return playerOvers.length > 0 && Math.min(...playerOvers) >= 12;
      case "player used as first-change bowler": return playerOvers.length > 0 && Math.min(...playerOvers) >= 3 && Math.min(...playerOvers) <= 7;
      case "player used outside primary overs": return false;
      case "player assigned death bowler role": return playerOvers.some((over) => over >= 16);
      case "player assigned new ball bowler role": return playerOvers.some((over) => over <= 2);
      case "player assigned middle-overs controller role": return playerOvers.filter((over) => over >= 7 && over <= 15).length >= 2;
      case "player assigned floating role": return false;
      case "player pushed down batting lineup": return lineupIndex >= 4 && Boolean(subject.isOpener || subject.hasBattedAt3 || subject.hasBattedAt4);
      case "player scored 30+ runs and bowled all 4 overs in that match": return Boolean(recentStats && recentStats.runs >= 30 && recentStats.oversBowled >= 4);
      case "player took a wicket and hit a boundary in the early season match":
      case "player took a wicket and hit a boundary in the mid season match":
      case "player took a wicket and hit a boundary in the do or die match": return Boolean(recentStats && recentStats.wickets >= 1 && (recentStats.fours ?? 0) + (recentStats.sixes ?? 0) >= 1);
      case "player scored 25+ at a 130+ strike rate in the early season match":
      case "player scored 25+ at a 130+ strike rate in the mid season match":
      case "player scored 25+ at a 130+ strike rate in the do or die match": return Boolean(recentStats && recentStats.runs >= 25 && recentStats.balls > 0 && recentStats.runs / recentStats.balls * 100 >= 130);
      case "player facing former team early in season":
      case "player facing former team mid season":
      case "player facing former team in late season virtual knockout":
      case "player facing former team in playoffs": return Boolean(recent && subject.currentTeamId !== team.id && (subject.iplHistory ?? []).some((entry) => entry.teamId === team.id));
      case "looking ahead to next season coaching changes":
      case "looking ahead to next season auction wishlist":
      case "looking ahead to next season auction rules":
      case "looking ahead to next season retentions":
      case "looking ahead comparing seasons":
      case "looking ahead with young core":
      case "looking ahead squad transition aging players": return phaseContext.phase === "next_season";
      default: return false;
    }
  };

  const candidates = SOCIAL_COMMENTS.filter((template) => {
    if (!template.platforms.includes(activePlatform)) return false;
    if (isTrainingComment(template.text)) return false;
    if (referencesUnsupportedFeature(template.text)) return false;
    if (isUnverifiedPreSeasonClaim(template.text)) return false;
    if (hasUnsupportedContextClaim(template.text)) return false;
    if (hasUnsupportedNumericClaim(template.text, template.requirements, template.validatePerformance)) return false;
    if (!topicEligible(template.topic)) return false;
    if (template.topic !== phaseContext.phase && !template.phases.includes(phaseContext.phase)) return false;
    
    // Strict Win/Loss validation
    const lastResult = lastTeamResult;
    const reqs = template.requirements || [];
    const isLossReq = reqs.some(r => r.includes("lost recent") || r.includes("team lost"));
    const isWinReq = reqs.some(r => r.includes("won recent") || r.includes("team won"));
    
    if (isLossReq && lastResult !== "L") return false;
    if (isWinReq && lastResult !== "W") return false;
    // Exact record requirements are mutually exclusive. A 3-0 side must not
    // receive a "1-1 start" reaction simply because both templates are in the
    // early-season catalogue.
    if (reqs.some((requirement) => /team has 1 win 1 loss/i.test(requirement))
      && !(teamWins === 1 && teamLosses === 1)) return false;
    if (reqs.some((requirement) => /team won first two matches/i.test(requirement))
      && !(teamResults.length >= 2 && teamResults.slice(0, 2).every((result) => result === "W"))) return false;
    if (reqs.some((requirement) => /team lost first two matches/i.test(requirement))
      && !(teamResults.length >= 2 && teamResults.slice(0, 2).every((result) => result === "L"))) return false;
    if (reqs.some((requirement) => /team won first three matches/i.test(requirement))
      && !(teamResults.length >= 3 && teamResults.slice(0, 3).every((result) => result === "W"))) return false;

    const finalOverWinReq = reqs.some((requirement) => /won match in last over/i.test(requirement));
    const finalOverLossReq = reqs.some((requirement) => /lost match in last over/i.test(requirement));
    const finalOverMatchReq = reqs.some((requirement) => /match went to last over/i.test(requirement));
    if (finalOverWinReq && (!recentReachedFinalOver || lastResult !== "W")) return false;
    if (finalOverLossReq && (!recentReachedFinalOver || lastResult !== "L")) return false;
    if (finalOverMatchReq && !recentReachedFinalOver) return false;
    
    if (template.tag.startsWith("losing_cause_") && lastResult !== "L") return false;

    // Streaks
    const winStreakReq = reqs.some(r => r.includes("winning streak") || r.includes("win streak"));
    const lossStreakReq = reqs.some(r => r.includes("losing streak") || r.includes("loss streak"));
    if (winStreakReq && (lastResult !== "W" || currentResultStreak < 2)) return false;
    if (lossStreakReq && (lastResult !== "L" || currentResultStreak < 2)) return false;

    // Standings / Positions
    const topOfTableReq = reqs.some(r => r.includes("top of the table") || r.includes("first place"));
    const top4Req = reqs.some(r => r.includes("top 4") || r.includes("top four"));
    const top2Req = reqs.some(r => r.includes("top 2") || r.includes("top two"));
    const bottomHalfReq = reqs.some(r => r.includes("bottom half") || r.includes("lower half"));
    const qualifiedReq = reqs.some(r => r.includes("qualified") || r.includes("playoff qualification"));
    
    if (topOfTableReq && (!hasStandings || teamRank !== 1)) return false;
    if (top4Req && (!hasStandings || teamRank < 1 || teamRank > 4)) return false;
    if (top2Req && (!hasStandings || teamRank < 1 || teamRank > 2)) return false;
    if (bottomHalfReq && (!hasStandings || teamRank <= 4)) return false;
    if (qualifiedReq && (!hasStandings || teamRank > 4 || playedTeamFixtures.length < 10)) return false;

    // Strict Chase vs Defend validation
    if (recent && recent.scorecard && ["clutch", "individual_match", "team_form"].includes(template.topic)) {
      const lowerText = template.text.toLowerCase();
      const userBattedFirst = recent.scorecard.inningsA.batting.some(player => squad.some(p => p.id === player.id));
      const teamWasChasing = !userBattedFirst;
      const teamWasDefending = userBattedFirst;
      
      const claimsChase = /\b(needed \d+ off|chase|chasing|get \d+ runs off|get over the line)\b/i.test(lowerText);
      const claimsDefend = /\b(defend|defended|defending|protect|choking the chase)\b/i.test(lowerText);
      
      if (claimsChase && !teamWasChasing) return false;
      if (claimsDefend && !teamWasDefending) return false;
    }
    
    return true;
  });
  const seed = playedTeamFixtures.reduce((sum, fixture) => sum + fixture.matchNumber * 17 + (fixture.winner === team.id ? 7 : 3), team.id.length * 19);
  const rotated = candidates.length ? [...candidates.slice(seed % candidates.length), ...candidates.slice(0, seed % candidates.length)] : [];
  const pick = (pool: Player[], index: number) => pool[index % Math.max(1, pool.length)] ?? fallback[index % Math.max(1, fallback.length)];
  const output: FanPost[] = [];
  const seenTemplateSignatures = new Set<string>();

  const semanticPools = (text: string, defaultPool: Player[]) => {
    const lower = text.toLowerCase();
    const isCaptainComment = /\b(captain|captaincy|leadership)\b/.test(lower);
    const isKeeperComment = /\b(keeper|wicketkeeper|glovework|stumping)\b/.test(lower);
    const isOpeningComment = /\b(opening with|open the batting|opening the batting|at the top|opening pair)\b/.test(lower);
    const isFinishingComment = /\b(finisher|finishing|finish games|death-over hitting)\b/.test(lower);
    const isBowlingComment = /\b(bowl|bowler|bowling|wicket|yorker|economy|spinner|spin attack|pacer|pace attack|death overs?|slower ball)\b/.test(lower);
    const isBattingComment = /\b(bat|batter|batting|runs?|innings|strike rate|orange cap|sixes|boundary hitter|top order|middle order)\b/.test(lower);
    const isAllRounderComment = /\b(all-round|all-rounder|all rounder|bat and ball|both departments|two-way|two-skill|all round|multi-skill)\b/.test(lower);
    const isTopOrderComment = /\b(top order|top-order|opening pair|open(?:ing)?|at the top)\b/.test(lower);
    const powerplayBattingSignal = /\b(bat|batter|batting|runs?|score|scoring|strike rate|sixes|boundary|aggression|advantage|middle order|top order)\b/.test(lower);
    const isPowerplayBattingComment = /\b(powerplay|power play)\b/.test(lower) && powerplayBattingSignal && !isBowlingComment;
    const battingLineup = battingFirstXI.length ? battingFirstXI : bowlingFirstXI;
    const topOrderBatters = battingLineup.length
      ? batters.filter((player) => { const index = battingLineup.indexOf(player.id); return index >= 0 && index <= 2; })
      : batters;
    const powerplayBatters = battingLineup.length
      ? batters.filter((player) => { const index = battingLineup.indexOf(player.id); return index >= 0 && index <= 3; })
      : batters;
    const openingBatters = battingLineup.length
      ? batters.filter((player) => { const index = battingLineup.indexOf(player.id); return index >= 0 && index <= 1; })
      : openers.length ? openers : batters;
    const middleOrderBatters = battingLineup.length
      ? batters.filter((player) => { const index = battingLineup.indexOf(player.id); return index >= 0 && index >= 2 && index <= 5; })
      : batters;
    let primary = defaultPool;
    const requiresOrangeCapCandidate = /orange cap/i.test(text);
    const requiresDebutant = /\b(make (his|their) debut|ipl debut|first ipl)\b/i.test(text);
    const requiresBreakoutCandidate = /\b(breakout player|breakout season|surprise package|star in the making)\b/i.test(text);
    if (requiresOrangeCapCandidate) primary = orangeCapCandidates;
    else if (requiresDebutant) primary = iplDebutants;
    else if (requiresBreakoutCandidate) primary = breakoutCandidates;
    else if (isCaptainComment && captain) primary = [captain];
    else if (isKeeperComment && keeper) primary = [keeper];
    else if (isOpeningComment) primary = openingBatters;
    else if (isFinishingComment) primary = finishers.length ? finishers : batters;
    else if (isBowlingComment) primary = bowlers;
    else if (isTopOrderComment) primary = topOrderBatters;
    else if (/ middle[- ]order /.test(lower)) primary = middleOrderBatters;
    else if (isPowerplayBattingComment) primary = powerplayBatters;
    else if (isAllRounderComment) {
      const allRounders = squad.filter(player => player.role === "All-Rounder");
      primary = allRounders.length ? allRounders : squad;
    }
    else if (isBattingComment) primary = batters;

    let secondary = primary;
    if (isTopOrderComment) secondary = topOrderBatters;
    else if (/ middle[- ]order /.test(lower)) secondary = middleOrderBatters;
    else if (isPowerplayBattingComment) secondary = powerplayBatters;
    if (/\b(young|youngster|uncapped)\s+\{b\}/i.test(text)) secondary = youngsters;
    else if (/\b(senior|veteran)\s+\{b\}/i.test(text)) secondary = veterans;
    else if (/\{b\}[^.]{0,45}\b(bowl|bowling|wicket|yorker)/i.test(text)) secondary = bowlers;
    else if (/\{b\}[^.]{0,45}\b(bat|runs?|score|hit|anchor|floater|opening)/i.test(text)) secondary = batters;
    // Youth/veteran comparison comments often describe both players. Select
    // the second subject from the group explicitly referenced by the prose,
    // rather than falling back to the whole squad.
    if (/\b(young|youth|youngster|uncapped|prospect)\b[^.]{0,55}\{b\}/i.test(text)) secondary = youngsters;
    else if (/\b(veteran|senior|legend|experience|experienced)\b[^.]{0,55}\{b\}/i.test(text)) secondary = veterans;
    const requiresSpecialCandidate = requiresOrangeCapCandidate || requiresDebutant || requiresBreakoutCandidate;
    return {
      primary: primary.length ? primary : requiresSpecialCandidate ? [] : defaultPool,
      secondary: secondary.length ? secondary : defaultPool,
    };
  };

  for (let index = 0; index < rotated.length && output.length < (recent ? 24 : 18); index += 1) {
    let template = rotated[index];
    const templateSignature = template.text.replace(/\s*\[[^\]]+\]\s*$/, "").trim().toLowerCase();
    if (seenTemplateSignatures.has(templateSignature)) continue;
    const pool = pools[template.topic];
    const rolePools = semanticPools(template.text, pool.length ? pool : fallback);
    let primaryPool = rolePools.primary;
    if ('eligible' in template) {
      const rule = (template as any).eligible;
      const filtered = primaryPool.filter(p => {
        if (typeof rule === "function") return rule(p);
        if (typeof rule === "string") return matchesEligibility(p, rule);
        return true;
      });
      if (filtered.length === 0) continue;
      primaryPool = filtered;
    }
    if (template.topic === "veteran_vs_youngster" || /^pre_season_youth_/.test(template.id)) {
      rolePools.secondary = primaryPool.some((player) => player.age >= 32) ? youngsters : veterans;
    }
    let subject = template.topic === "captaincy" ? captain : pick(primaryPool, index);
    if (!subject) continue;
    if (template.id === "early_bal_reddit_002") {
      const latestBatting = recent?.scorecard
        ? (recent.teamA === team.id ? recent.scorecard.inningsA.batting : recent.scorecard.inningsB.batting)
        : [];
      const latestBowling = recent?.scorecard
        ? (recent.teamA === team.id ? recent.scorecard.inningsB.bowling : recent.scorecard.inningsA.bowling)
        : [];
      const overseasPaceBowlers = latestBowling.filter((entry) => {
        const player = players[entry.id];
        return player?.nationality === "Overseas" && player.role === "Pace Bowler";
      }).length;
      const overseasTopOrderBatters = latestBatting.slice(0, 3).filter((entry) => {
        const player = players[entry.id];
        return player?.nationality === "Overseas" && isPrimaryBatter(player);
      }).length;
      if (overseasPaceBowlers !== 2 || overseasTopOrderBatters !== 2) continue;
    }
    const finalBallFact = finalBallWinningFact(recent);
    if (isFinalBallWinningClaim(template.text) && (
      !finalBallFact
      || finalBallFact.strikerId !== subject.id
      || finalBallFact.runsOffBat <= 0
    )) continue;
    // Other delivery-specific claims still have no per-template event
    // binding in the feed. Keep them withheld rather than guessing.
    if (hasUnverifiableDeliveryClaim(template.text)) continue;

    const structuredTemplate = SOCIAL_COMMENTS.find((item) => item.id === template.id);
    if (structuredTemplate) {
      const currentEntry = (subject.iplHistory ?? []).find((entry) => entry.season === String(props.currentSeason) && entry.teamId === team.id && entry.price > 0);
      const previousEntry = (subject.iplHistory ?? []).find((entry) => entry.season === String(props.currentSeason - 1));
      const isNewAuctionSigning = Boolean(currentEntry && !subject.isRetained && previousEntry?.teamId !== team.id);
      const isRetention = subject.isRetained === true;
      const isRtm = Boolean(currentEntry?.isRtm);
      const isSquadAnalysis = structuredTemplate.tag === "team_squad_analysis";
      const isDeparture = structuredTemplate.tag === "team_departures";
      // Post-auction sections are mutually exclusive. This prevents a new
      // auction signing from being described as a retention or RTM player.
      if (structuredTemplate.tag === "team_retention" && !isRetention) continue;
      if (structuredTemplate.tag === "team_rtm" && !isRtm) continue;
      if (structuredTemplate.tag === "team_bargains" && !isNewAuctionSigning) continue;
      if (structuredTemplate.tag === "team_needs" && !isNewAuctionSigning) continue;
      if (isDeparture || (!isSquadAnalysis && !isRetention && !isRtm && !isNewAuctionSigning)) continue;
      if (!isSquadAnalysis && !currentEntry) continue;
      if (currentEntry && structuredTemplate.maxPrice !== undefined && currentEntry.price > structuredTemplate.maxPrice) continue;
      if (currentEntry && structuredTemplate.minPrice !== undefined && currentEntry.price < structuredTemplate.minPrice) continue;
      if (!matchesEligibility(subject, structuredTemplate.eligible)) continue;

      // Strict player-centric metadata requirements checks
      const reqs = structuredTemplate.requirements || [];
      const price = currentEntry ? currentEntry.price : 0;
      
      const priceHighReq = reqs.some(r => r.includes("price >= 1000") || r.includes("bought for price >= 1000") || r.includes("price >= 800") || r.includes("price >= 600"));
      const priceLowReq = reqs.some(r => r.includes("price <= 400") || r.includes("bought for price <= 400") || r.includes("price <= 300"));
      const youngsterReq = reqs.some(r => r.includes("youngster") || r.includes("young"));
      const veteranReq = reqs.some(r => r.includes("veteran") || r.includes("senior"));
      
      if (priceHighReq) {
        let minPriceLimit = 600;
        if (reqs.some(r => r.includes("price >= 1000"))) minPriceLimit = 1000;
        else if (reqs.some(r => r.includes("price >= 800"))) minPriceLimit = 800;
        if (price < minPriceLimit) continue;
      }
      
      if (priceLowReq) {
        let maxPriceLimit = 400;
        if (reqs.some(r => r.includes("price <= 300"))) maxPriceLimit = 300;
        if (price > maxPriceLimit || price <= 0) continue;
      }
      
      if (youngsterReq && subject.age >= 26) continue;
      if (veteranReq && subject.age < 30) continue;

      const hasSeasonStatsPhase = ["early_season", "mid_season", "late_season", "playoffs", "knocked_out", "next_season"].includes(phaseContext.phase);

      // Verify specific templates
      if (hasSeasonStatsPhase) {
        // Verify critical template: make sure they haven't actually won any games with 40+ runs
        if (template.id === "mid_price_x_002") {
          let matchWinningKnocks = 0;
          playedTeamFixtures.forEach((fixture) => {
            if (fixture.winner === team.id && fixture.scorecard) {
              const isTeamA = fixture.teamA === team.id;
              const batting = isTeamA ? fixture.scorecard.inningsA.batting : fixture.scorecard.inningsB.batting;
              const entry = batting.find(e => e.id === subject.id);
              if (entry && (entry.runs ?? 0) >= 40) {
                matchWinningKnocks++;
              }
            }
          });
          if (matchWinningKnocks > 0) continue;
        }

        // Verify peak mid-season fitness comment
        if (template.id === "mid_match_reddit_024") {
          const mStats = recentMatchStats[subject.id];
          if (!mStats) continue;
          const dismissalText = (mStats.dismissal ?? "").toLowerCase();
          if (dismissalText.includes("run out") || dismissalText.includes("run-out")) continue;
          const runningRuns = mStats.runs - ((mStats.fours ?? 0) * 4 + (mStats.sixes ?? 0) * 6);
          if (runningRuns < 12) continue;
        }
      }

      // Check base price claims
      if (structuredTemplate.text.toLowerCase().includes("at base price")) {
        if (currentEntry && currentEntry.price !== subject.basePrice) continue;
      }
    }
    let alternative = pick(rolePools.secondary, index + 1);
    if (alternative?.id === subject.id) alternative = pick(rolePools.secondary, index + 2);
    // Never render an unresolved or semantically impossible second subject.
    // A generic fallback name made otherwise valid-looking posts claim that a
    // random squad player was the intended comparison (especially in youth /
    // veteran posts).  Templates requiring a second name must have a real,
    // distinct player from the appropriate semantic pool.
    if (template.text.includes("{b}")) {
      if (!alternative || alternative.id === subject.id) continue;
      const secondIsYoung = /\b(young|youth|youngster|uncapped|prospect)\b[^.]{0,70}\{b\}/i.test(template.text);
      const secondIsVeteran = /\b(veteran|senior|legend|experience|experienced)\b[^.]{0,70}\{b\}/i.test(template.text);
      if (secondIsYoung && alternative.age >= 27) continue;
      if (secondIsVeteran && alternative.age < 30) continue;
      // Role-specific comparisons must not silently substitute an unrelated
      // player when the requested pool is empty.
      if (/\{b\}[^.]{0,55}\b(bowl|bowling|wicket|yorker|spinner|spin|pace|pacer)\b/i.test(template.text)
        && !(alternative.role === "Pace Bowler" || alternative.role === "Spin Bowler" || (alternative.role === "All-Rounder" && alternative.currentBowling > alternative.currentBatting))) continue;
      if (/\{b\}[^.]{0,55}\b(bat|runs?|score|hit|anchor|floater|opening)\b/i.test(template.text)
        && alternative.currentBatting < alternative.currentBowling) continue;
    }
    if (template.text.includes("{keeper}") && !keeper) continue;
    if (template.text.includes("{captain}") && !captain) continue;
    const usesMatchStats = template.topic === "individual_match" || template.topic === "clutch";
    const validatorSource = structuredTemplate?.validatePerformance?.toString().replace(/\s/g, "") ?? "";
    const hasSpecificPerformanceValidator = Boolean(validatorSource && !validatorSource.includes("=>true"));
    const performanceTopic = usesMatchStats || Boolean(
      structuredTemplate
      && structuredTemplate.text.includes("{a}")
      && (hasSpecificPerformanceValidator || PLAYER_PERFORMANCE_TAGS.has(structuredTemplate.tag))
    );
    // Each catalogue entry declares its own requirements. Match and clutch
    // reactions always need scorecard evidence; other posts only do when
    // their individual requirement explicitly makes a form claim.
    const requiresPerformanceEvidence = performanceTopic
      || commentRequiresStatEvidence(structuredTemplate?.requirements ?? template.requirements ?? [], template.topic);
    const evidenceScope = performanceScope(template.topic);
    const stats = performanceTopic || requiresPerformanceEvidence
      ? (evidenceScope === "match" ? recentMatchStats[subject.id] : playerStats[subject.id])
      : playerStats[subject.id];
    // Every catalogue requirement is now evaluated explicitly. Unknown or
    // currently unobservable requirements fail closed, so prose cannot be
    // emitted merely because it happened to match a broad keyword rule.
    if (structuredTemplate && !structuredTemplate.requirements.every((requirement) => (
      requirementIsSatisfied(requirement, structuredTemplate, subject, stats)
    ))) continue;
    const claimText = template.text.toLowerCase();
    const claimsFinal = /\b(?:the\s+)?final\b/.test(claimText);
    const claimsQualifier = /\bqualifier\b/.test(claimText);
    const claimsEliminator = /\beliminator\b/.test(claimText);
    if (claimsFinal && recent?.stage !== "final") continue;
    if (claimsQualifier && !recent?.stage?.startsWith("qualifier")) continue;
    if (claimsEliminator && recent?.stage !== "eliminator") continue;
    if (/\b(?:lifting|lifted|bringing|brought) (?:the )?(?:championship )?trophy|\bchampionship[- ]winning captain|\bchampions?\b.*\b(?:today|tonight|now)\b/i.test(template.text)
      && !(recent?.stage === "final" && lastTeamResult === "W")) continue;
    if (/\b(?:fell short|lost|losing) in the final\b/i.test(template.text)
      && !(recent?.stage === "final" && lastTeamResult === "L")) continue;
    if (/\b(?:captain(?:'s)? knock|leading from the front).*\bfinal\b|\bhalf-century in the final\b/i.test(template.text)) {
      if (recent?.stage !== "final" || !stats || stats.runs < 50) continue;
    }
    if (/\bplayer of the match\b/i.test(template.text)
      && recent?.simulation?.playerOfTheMatchId !== subject.id) continue;
    if (/\b(?:run-?out|direct hit)\b/i.test(template.text)) {
      const subjectMadeRunOut = recent?.simulation?.innings.some((innings) => innings.oversDetail.some((over) => (
        over.deliveries.some((delivery) => delivery.wicket?.kind === "run-out" && delivery.wicket.fielderId === subject.id)
      )));
      if (!subjectMadeRunOut) continue;
    }
    if (/\b(?:winning runs|finished the chase|finish(?:ed)? the chase)\b/i.test(template.text)) {
      const winningDelivery = decisiveWinningDelivery(recent);
      if (!winningDelivery || winningDelivery.strikerId !== subject.id || winningDelivery.runsOffBat <= 0) continue;
    }
    if (requiresPerformanceEvidence) {
      const isBatter = subject.currentBatting >= subject.currentBowling;
      const sentiment = structuredTemplate
        ? auditedPerformanceSentiment(structuredTemplate)
        : performanceSentiment(template.tone);
      if (!passesPerformanceEvidence(stats, isBatter, sentiment, evidenceScope)) continue;
    }
    if (performanceTopic && /\bthrowing away 30s|convert(?:ing)? 30s|thirties\b/i.test(template.text)) {
      const scores = seasonBattingScores[subject.id] ?? [];
      const thirties = scores.filter((score) => score >= 30 && score < 50).length;
      if (thirties < 2) continue;
    }
    if (structuredTemplate?.validatePerformance) {
      const isDummy = structuredTemplate.validatePerformance.toString().replace(/\s/g, '').includes("=>true");
      if (!isDummy) {
        if (!stats || !structuredTemplate.validatePerformance(stats)) continue;
      } else {
        if (!stats) continue;
        const tag = template.tag;
        const isBatter = subject.currentBatting >= subject.currentBowling;
        
        if (tag === "batting_form") {
          const runs = stats.runs ?? 0;
          if (runs < 29) continue;
        }
        if (tag === "bowling_form") {
          const wickets = stats.wickets ?? 0;
          const overs = stats.oversBowled ?? 0;
          const econ = overs > 0 ? stats.runsConceded / overs : 10;
          if (wickets < 2 && econ > 7.0) continue;
        }
        if (tag === "price_tag_pressure") {
          if (isBatter) {
            const avg = stats.runs / Math.max(1, stats.matches || 1);
            if (stats.runs < 80 || avg < 25) continue;
          } else {
            const econ = stats.oversBowled > 0 ? (stats.runsConceded / stats.oversBowled) : 10;
            if (stats.wickets < 4 || econ > 8.5) continue;
          }
        }
      }
    }
    if (template.tag.startsWith("losing_cause_") && stats) {
      const isBattingCause = template.tag === "losing_cause_batting";
      const isBowlingCause = template.tag === "losing_cause_bowling";
      const isAllRoundCause = template.tag === "losing_cause_allRounder";
      const battingValue = stats.balls >= 15 && stats.runs >= 30;
      const bowlingValue = stats.oversBowled >= 2 && (stats.wickets >= 2 || (stats.wickets >= 1 && economy(stats) <= 7.5));
      const allRoundValue = stats.runs >= 20 && stats.wickets >= 1;
      if ((isBattingCause && !battingValue) || (isBowlingCause && !bowlingValue) || (isAllRoundCause && !allRoundValue) || (!isBattingCause && !isBowlingCause && !isAllRoundCause && !(battingValue || bowlingValue))) continue;
    }
    const price = latestPrice(subject);
    if (template.text.includes("{runs}") && !stats?.runs) continue;
    if (template.text.includes("{sr}") && !stats?.balls) continue;
    if (template.text.includes("{econ}") && !stats?.oversBowled) continue;
    if (template.text.includes("{runsConceded}") && !stats?.oversBowled) continue;
    if (template.text.includes("{wickets}") && !stats?.oversBowled) continue;
    if (template.text.includes("{price}") && price === undefined) continue;
    if (["individual_match", "team_form", "clutch"].includes(template.topic) && !(stats?.matches > 0)) continue;
    const position = positionSuitability(subject, battingFirstXI.length ? battingFirstXI : bowlingFirstXI);
    if (template.topic === "role_misuse" && Boolean((template as any).isPraiseVariant) !== position.isSuitable) continue;
    const priceText = price === undefined ? "the recorded fee" : price >= 100
      ? `₹${(price / 100).toFixed(price % 100 === 0 ? 0 : 2)} Cr`
      : `₹${price} Lakhs`;

    const getStatsBracket = (): string => {
      if (!template.text.includes("{a}")) return "";
      const lowerText = template.text.toLowerCase();
      const isBatter = subject.currentBatting >= subject.currentBowling;
      const isRecentForm = /\b(form|consistency|maintaining|continue|continuing|streak|rhythm|keeps? (it )?going|momentum|slump|decline|declining|in a row|consecutive|slumping|recent|last \d+ matches|last \d+ games)\b/i.test(lowerText);
      const isClutchOrMatch = ["individual_match", "clutch"].includes(template.topic);
      const isSeason = !isClutchOrMatch && (/\b(season|year|campaign|price|auction|signing|bargain|value|mid-season|late-season)\b/i.test(lowerText) || ["price_tag", "youngsters"].includes(template.topic));

      const pStats = playerStats[subject.id];
      const rStats = recentMatchStats[subject.id];

      if (isRecentForm) {
        if (isBatter) {
          const scores = seasonBattingScores[subject.id] ?? [];
          if (scores.length > 0) {
            let matchCount = 3;
            const numMatch = lowerText.match(/\b(\d+)\s*(?:consecutive|matches|games|low|wins|losses|-match|-game)/);
            if (numMatch) matchCount = parseInt(numMatch[1]);
            const recentScores = scores.slice(-matchCount);
            return `[Recent: ${recentScores.join(", ")}]`;
          }
        } else {
          const wicketsList = seasonBowlingWickets[subject.id] ?? [];
          if (wicketsList.length > 0) {
            let matchCount = 3;
            const numMatch = lowerText.match(/\b(\d+)\s*(?:consecutive|matches|games|low|wins|losses|-match|-game)/);
            if (numMatch) matchCount = parseInt(numMatch[1]);
            const recentWickets = wicketsList.slice(-matchCount);
            return `[Recent: ${recentWickets.join(", ")}]`;
          }
        }
      } else if (isSeason) {
        if (pStats && pStats.matches > 0) {
          if (isBatter) {
            const avg = (pStats.runs / pStats.matches).toFixed(1);
            const sr = pStats.balls > 0 ? (pStats.runs / pStats.balls * 100).toFixed(1) : "0.0";
            return `[Season: ${pStats.runs} runs @ ${avg} Avg, ${sr} SR]`;
          } else {
            const econ = pStats.oversBowled > 0 ? (pStats.runsConceded / pStats.oversBowled).toFixed(1) : "0.0";
            return `[Season: ${pStats.wickets} wkts @ ${econ} Econ]`;
          }
        }
      } else {
        if (rStats && rStats.matches > 0) {
          if (rStats.balls > 0 && rStats.oversBowled > 0) {
            const econ = (rStats.runsConceded / rStats.oversBowled).toFixed(1);
            return `[Last match: ${rStats.runs} (${rStats.balls}) · ${rStats.wickets}/${rStats.runsConceded} (${econ} Econ)]`;
          }
          if (isBatter) {
            return `[Last match: ${rStats.runs} (${rStats.balls})]`;
          } else {
            const econ = rStats.oversBowled > 0 ? (rStats.runsConceded / rStats.oversBowled).toFixed(1) : "0.0";
            return `[Last match: ${rStats.wickets}/${rStats.runsConceded} (${econ} Econ)]`;
          }
        }
      }
      return "";
    };

    const bracket = requiresPerformanceEvidence && stats
      ? formatPerformanceFooter(stats, evidenceScope)
      : getStatsBracket();

    let comment = template.text
      .replaceAll("{a}", subject.name).replaceAll("{b}", alternative?.name ?? "another squad player")
      .replaceAll("{keeper}", keeper?.name ?? "our wicketkeeper").replaceAll("{captain}", captain?.name ?? "our captain")
      .replaceAll("{team}", team.shortName).replaceAll("{rival}", recent ? (recent.teamA === team.id ? recent.teamB : recent.teamA) : "the opposition")
      .replaceAll("{price}", priceText).replaceAll("{venue}", recent?.simulation?.conditions.stadiumName ?? team.homeGround)
      .replaceAll("{colours}", TEAM_COLOUR_NAMES[team.id] ?? "the club colours")
      .replaceAll("{pos}", position.positionName).replaceAll("{reason}", position.reason)
      .replaceAll("{runs}", `${stats?.runs ?? 0}`).replaceAll("{balls}", `${stats?.balls ?? 0}`)
      .replaceAll("{sr}", stats?.balls ? (stats.runs / stats.balls * 100).toFixed(1) : "")
      .replaceAll("{econ}", stats?.oversBowled ? economy(stats).toFixed(1) : "")
      .replaceAll("{runsConceded}", `${stats?.runsConceded ?? 0}`)
      .replaceAll("{wickets}", `${stats?.wickets ?? 0}`);

    if (bracket) {
      comment += ` ${bracket}`;
    }

    const referencedSeason = phaseContext.phase === "next_season" ? props.currentSeason + 1 : props.currentSeason;
    comment = comment.replaceAll("2026", String(referencedSeason)).replaceAll("2027", String(referencedSeason));
    if (/keeper|glovework|stumping/i.test(comment) && keeper) comment = comment.replaceAll(subject.name, keeper.name);
    // A catalogue typo must never be visible as fabricated-looking output.
    if (/\{[A-Za-z]+\}/.test(comment)) continue;

    output.push({
      id: `${template.id}_${seed}_${output.length}`,
      username: `Fan ${seed + output.length + 1}`,
      comment,
      topic: template.topic,
      tag: (() => {
        const isPlayerSpecific = ["individual_match", "clutch", "price_tag", "youngsters", "role_misuse", "balance", "impact_sub"].includes(template.topic);
        if (isPlayerSpecific && subject) {
          const nameParts = subject.name.trim().split(/\s+/);
          return hashtagSafe(nameParts[nameParts.length - 1]);
        }
        const tagPart = structuredTemplate ? toCamelCase(structuredTemplate.tag) : toCamelCase(template.topic);
        return `${hashtagSafe(team.shortName)}${tagPart}`;
      })(),
      publishedAt: recent?.date ?? phasePublishedAt,
    });
    seenTemplateSignatures.add(templateSignature);
  }
  return { posts: sortPostsChronologically(output), phase: phaseContext.phase, label: phaseContext.label };
}

function fixturePreviews(
  fixtures: SocialFixture[],
  teams: Record<string, Team>,
  day: string,
  season: number,
  userTeamId: string,
): PublishedSocialPost[] {
  const announced = getSeasonScheduleAnnouncementDate(season);
  if (!day || day < announced) return [];

  const regularFixtures = fixtures.filter(fixture => !fixture.stage || fixture.stage === "league");
  const opener = regularFixtures.reduce<SocialFixture | undefined>((first, fixture) =>
    fixture.date && (!first?.date || fixture.date < first.date || (fixture.date === first.date && fixture.matchNumber < first.matchNumber))
      ? fixture : first, undefined);

  return fixtures.flatMap((fixture): PublishedSocialPost[] => {
    const { date, teamA, teamB } = fixture;
    const isOpener = fixture.id === opener?.id;
    const isUserMatch = teamA === userTeamId || teamB === userTeamId;
    if (!date || (fixture.stage && fixture.stage !== "league" && (!teams[teamA] || !teams[teamB]))) return [];
    const publishedAt = fixture.stage && fixture.stage !== "league" ? date : isOpener ? announced : [announced, addDaysToDateKey(date, -1)].sort()[1];
    if (day < publishedAt) return [];

    const home = teams[teamA]?.shortName ?? teamA;
    const away = teams[teamB]?.shortName ?? teamB;
    const pairing = `${home} v ${away}`;
    const matchDate = formatLongDisplayDate(new Date(`${date}T00:00:00`));
    const id = `match:${season}:${fixture.id}:preview`;
    const club = teams[userTeamId]?.shortName ?? userTeamId;
    const clubAccount = isUserMatch ? `${club}Official` : "IPL Match Desk";

    const previous = fixtures.filter(f => f.played && f.date && f.date < publishedAt && [f.teamA,f.teamB].includes(teamA) && [f.teamA,f.teamB].includes(teamB)).sort((a,b) => b.date!.localeCompare(a.date!))[0];
    if (!isOpener && !isUserMatch && fixture.stage !== "final") return [];
    const focusTeam = isUserMatch ? userTeamId : teamA;
    const opponent = focusTeam === teamA ? teamB : teamA;
    const fan = previewVoices(id+":stands",publishedAt,focusTeam,opponent,fixture.stage === "final" ? "final" : isOpener ? "opener" : previous?.winner ? "rematch" : "next",previous?.winner);
    const posts: PublishedSocialPost[] = [
      ...(isUserMatch ? [fan] : []),
      {
        id: `${id}:x`, platform: "x", username: "IPL Match Desk", publishedAt, tag: "Fixtures",
        comment: isOpener
          ? `The IPL fixture list is out. ${pairing} opens the season on ${matchDate}.`
          : `On the schedule for ${matchDate}: ${pairing}.`,
      },
      {
        id: `${id}:reddit`, platform: "reddit", username: "r/IPLMatchThreads", publishedAt, tag: "MatchPreview",
        comment: isOpener
          ? `${pairing} opens the IPL on ${matchDate}.\n\nFirst team sheets of the season are always revealing. Which position will you look at first when the XIs come out?`
          : `Selection thread for ${pairing} on ${matchDate}.\n\nIf you could change one thing for this fixture, would you alter the batting order or pick a different bowling option?`,
      },
      {
        id: `${id}:instagram`, platform: "instagram", username: clubAccount, publishedAt, tag: "Fixtures",
        comment: isOpener ? `Save the date. The IPL opens with ${pairing}.` : isUserMatch ? `Next on the calendar for ${club}: ${pairing}.` : `The IPL final is set. ${pairing}.`,
        graphic: { title: pairing, detail: matchDate },
      },
    ];
    return posts.map(post => ({ ...post, teamIds: [teamA, teamB] }));
  });
}

function matchPublications(fixtures: SocialFixture[], teams: Record<string, Team>, day: string, season: number, players: Record<string, Player>, events: SocialEvents, userTeamId: string): PublishedSocialPost[] {
  return fixtures.flatMap((fixture): PublishedSocialPost[] => {
    const { date, scoreA, scoreB, winner } = fixture;
    if (!fixture.played || !date || date > day || !scoreA || !scoreB) return [];
    const home = teams[fixture.teamA]?.shortName ?? fixture.teamA;
    const away = teams[fixture.teamB]?.shortName ?? fixture.teamB;
    const club = winner ? teams[winner]?.name ?? winner : undefined;
    const result = fixture.simulation?.resultText || (club ? `${club} win` : "Match complete");
    const score = `${home} ${scoreA.runs}/${scoreA.wickets} · ${away} ${scoreB.runs}/${scoreB.wickets}`;
    const id = `match:${season}:${fixture.id}`;
    const posts: PublishedSocialPost[] = [
      { id: `${id}:result`, platform: "x", username: "IPL Match Desk", publishedAt: date, tag: "Matchday", comment: `${result}. ${score}.` },
      { id: `${id}:discussion`, platform: "reddit", username: "r/IPLMatchThreads", publishedAt: date, tag: "MatchDiscussion", comment: `What turned ${home} v ${away}?\n\n${score}. Which selection or passage of play made the biggest difference for you?` },
      { id: `${id}:card`, platform: "instagram", username: winner ? `${teams[winner]?.shortName ?? winner}Official` : "IPL Match Desk", publishedAt: date, tag: "Matchday", authorTeamId: winner, comment: club ? `A win for ${club} against ${winner === fixture.teamA ? away : home}.` : `The final scores from ${home} v ${away}.`, graphic: { title: result, detail: score } },
    ];
    const innings = fixture.simulation?.innings ?? [];
    const batters = innings.flatMap(innings => innings.batting).filter(row => row.runs >= 50 && row.balls > 0);
    const lead = batters.sort((a, b) => b.runs - a.runs || a.balls - b.balls)[0];
    if (lead?.name) {
      posts.push({ id: `${id}:batting`, platform: "x", username: "The Crease Report", publishedAt: date, tag: "BattingStats", comment: `${lead.name}: ${lead.runs}${lead.notOut ? "*" : ""} off ${lead.balls} at a strike rate of ${(100 * lead.runs / lead.balls).toFixed(1)}. The highest individual score in ${home} v ${away}.` });
    }
    const spell = innings.flatMap(entry => entry.bowling)
      .filter(row => row.wickets >= 3 && row.balls > 0)
      .sort((a, b) => b.wickets - a.wickets || a.runsConceded - b.runsConceded)[0];
    if (spell) {
      const figures = `${spell.wickets}/${spell.runsConceded}`;
      posts.push({
        id: `${id}:spell`, platform: "x", username: "The Bowling Ledger", publishedAt: date, tag: "BowlingStats",
        comment: spell.wickets >= 5
          ? `Five or more wickets in a T20 innings takes some doing. ${spell.name} took ${figures} in ${home} v ${away}.`
          : `${figures} for ${spell.name}, who conceded ${(spell.runsConceded * 6 / spell.balls).toFixed(2)} an over in ${home} v ${away}.`,
      });
    }

    const award = fixture.simulation?.playerOfTheMatchName;
    if (award) {
      posts.push({
        id: `${id}:award`, platform: "instagram", username: "IPL Match Desk", publishedAt: date, tag: "MatchAward",
        comment: `A round of applause for ${award}, the match award winner in ${home} v ${away}.`,
        graphic: { title: "Player of the match", detail: award },
      });
    }

    const winningInnings = innings.find(entry => entry.battingTeamId === winner);
    const losingInnings = innings.find(entry => entry.battingTeamId !== winner);
    if (lead && winningInnings && losingInnings && losingInnings.batting.includes(lead)) {
      posts.push({
        id: `${id}:losing-innings`, platform: "reddit", username: "u/AcrossTheSquare", publishedAt: date, tag: "BattingDiscussion",
        comment: `How do you judge a big innings in defeat?\n\n${lead.name} made ${lead.runs} off ${lead.balls}, the highest score of the match, yet finished on the losing side. I’d start by looking at where the rest of the runs came from. Does that innings change how you read the result?`,
      });
    }
    const photos = fixture.simulation && matchPhotoEvents(fixture.simulation, players, fixture.teamA, fixture.teamB);
    const highlight = fixture.simulation && fieldingHighlight(fixture.simulation, players);
    if (highlight) posts.push({
      id: id + ":fielding", platform: "instagram", username: "IPL Match Desk", publishedAt: date, tag: "Fielding",
      comment: highlight.comment, graphic: { title: "In the field", detail: home + " v " + away },
      photo: { ...highlight.photo, homeId: fixture.teamA },
    });
    posts.push(...matchVoices(id, date, fixture.teamA, fixture.teamB, winner, fixture.stage, fixture.simulation, players, events, season, userTeamId));
    const close = /\b[1-6] runs?\b|\b1 wicket\b|super over/i.test(result);
    const featuredTeam = innings.find(entry => lead && entry.batting.includes(lead))?.battingTeamId;
    return posts.map(post => ({
      ...post, teamIds: [fixture.teamA, fixture.teamB],
      photo: post.photo ?? photos?.get(post.tag === "CaptainsCorner" ? "captain:" + post.authorTeamId : post.id.slice(id.length + 1)),
      match: { winner, stage: fixture.stage, close, featuredTeam: post.tag === "BattingStats" ? featuredTeam : undefined },
    }));
  });
}

function mergeSocialPosts(previous: PublishedSocialPost[], incoming: PublishedSocialPost[]) {
  return Array.from(new Map([...previous, ...incoming].map(post => [post.id, post])).values());
}

type SocialReaction = { liked?: boolean; shared?: boolean; saved?: boolean; savedAt?: number; vote?: -1 | 0 | 1; read?: boolean };
type SocialReactions = Record<string, SocialReaction>;
type SocialPanel = "feed" | "notifications" | "conversations" | "bookmarks" | "profile" | "explore";
type SocialSearchTarget = { kind: "team" | "player" | "match"; id: string; label: string; terms: string; fixture?: SocialFixture; season?: number };
const normalizeSearchTerms = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, "");

function socialSearchHistory<T extends { date?: string }>(entries: T[], recent: number, older: number) {
  const sorted = [...entries].sort((a, b) => (b.date ?? "").localeCompare(a.date ?? ""));
  const tail = sorted.slice(recent);
  return [...sorted.slice(0, recent), ...tail.filter((_, i) => i % Math.max(1, Math.ceil(tail.length / older)) === 0).slice(0, older)];
}
type SocialProfileTab = "overview" | "posts" | "replies";

function readReactions(key: string): SocialReactions {
  try {
    return JSON.parse(window.localStorage.getItem(key) ?? "{}") ?? {};
  } catch {
    return {};
  }
}

export default function SocialMediaPage(props: SocialMediaPageProps) {
  return <SocialMediaFeed key={props.saveId} {...props} />;
}

function SocialMediaFeed(props: SocialMediaPageProps) {
  const [activePlatform, setActivePlatform] = useState<SocialPlatform>(props.initialPlatform ?? "x");
  const [threadId, setThreadId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const [replyTarget, setReplyTarget] = useState<PublishedSocialPost>();
  const [branches, setBranches] = useState<Record<string, boolean>>({});
  const [socialPanel, setSocialPanel] = useState<SocialPanel>("feed");
  const [profileTab, setProfileTab] = useState<SocialProfileTab>(props.initialPlatform === "reddit" ? "overview" : "posts");
  const [highlightReply, setHighlightReply] = useState<string>();
  const developerTools = useDeveloperToolsEnabled();
  const [inspectReply, setInspectReply] = useState(false);
  const [conversation, setConversation] = useState<{ id: string; posts: PublishedSocialPost[] }>();
  const [threadError, setThreadError] = useState(false);
  const [threadAttempt, setThreadAttempt] = useState(0);
  const [sending, setSending] = useState(false);
  const [replyError, setReplyError] = useState(false);
  const sendingRef = useRef(false);
  const [selectedTrend, setSelectedTrend] = useState<string | null>(null);
  const officialHandle = `${hashtagSafe(props.team.shortName)}Official`;
  const managerName = `${props.team.shortName} Manager`;
  const { saveId, teams, fixtures, currentDate, currentSeason } = props;
  const reactionKey = `im27-social-reactions:${saveId}`;
  const [reactions, setReactions] = useState(() => readReactions(reactionKey));
  const [reactionError, setReactionError] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<{ id: string; copied: boolean } | null>(null);

  useEffect(() => {
    function syncReactions(event: StorageEvent) {
      if (event.key === reactionKey || event.key === null) setReactions(readReactions(reactionKey));
    }
    window.addEventListener("storage", syncReactions);
    return () => window.removeEventListener("storage", syncReactions);
  }, [reactionKey]);

  function updateReaction(id: string, update: (reaction: SocialReaction) => SocialReaction) {
    const current = saveId ? readReactions(reactionKey) : reactions;
    const next = { ...current, [id]: update(current[id] ?? {}) };
    try {
      if (saveId) window.localStorage.setItem(reactionKey, JSON.stringify(next));
      setReactions(next);
      setReactionError(false);
    } catch {
      setReactionError(true);
    }
  }
  const [published, setPublished] = useState<PublishedSocialPost[]>([]);
  const [publishedReplies, setPublishedReplies] = useState<PublishedSocialPost[]>([]);
  const [storageFailed, setStorageFailed] = useState(false);
  const [loadedHistory, setLoadedHistory] = useState(false);
  const indexedPosts = useRef<Map<string, PublishedSocialPost>>();
  const teamId = props.team.id;
  const [searchQuery, setSearchQuery] = useState("");
  const [searchDropdownOpen, setSearchDropdownOpen] = useState(false);
  const [searchTarget, setSearchTarget] = useState<SocialSearchTarget>();
  const [searchBusy, setSearchBusy] = useState(false);
  const [searchError, setSearchError] = useState(false);
  const [exploredPosts, setExploredPosts] = useState<PublishedSocialPost[]>([]);
  const searchRequest = useRef(0);
  const searchableMatches = useMemo(() => {
    if (socialPanel !== "explore" && !searchDropdownOpen) return [];
    const matches = new Map<string, { fixture: SocialFixture; season: number }>();
    for (const archive of [...props.archivedSeasons ?? [], { season: currentSeason, fixtures }]) {
      for (const entry of archive.fixtures ?? []) {
        const fixture = entry as Partial<SocialFixture> | null;
        if (!fixture?.id || !fixture.teamA || !fixture.teamB || !fixture.date) continue;
        if (archive.season !== currentSeason && (!fixture.played || fixture.date > currentDate)) continue;
        matches.set(`${archive.season}:${fixture.id}`, { fixture: fixture as SocialFixture, season: archive.season });
      }
    }
    return Array.from(matches.values()).sort((a, b) => Number(b.fixture.played) - Number(a.fixture.played)
      || (a.fixture.played ? b.fixture.date!.localeCompare(a.fixture.date!) : a.fixture.date!.localeCompare(b.fixture.date!)));
  }, [socialPanel, searchDropdownOpen, props.archivedSeasons, currentSeason, fixtures, currentDate]);
  const searchIndex = useMemo(() => {
    if (socialPanel !== "explore" && !searchDropdownOpen) return [];
    const found: SocialSearchTarget[] = [
      ...Object.values(teams).map(team => ({ kind: "team" as const, id: team.id, label: team.name, terms: `${team.name} ${team.shortName}` })),
      ...Array.from(new Map([...props.events.retirements.map(p => [p.playerId, p.name] as const), ...Object.values(props.players).map(p => [p.id, p.name] as const)]).entries()).map(([id, name]) => ({ kind: "player" as const, id, label: name, terms: name })),
      ...searchableMatches.map(({ fixture, season }) => {
        const a = teams[fixture.teamA]?.shortName ?? fixture.teamA;
        const b = teams[fixture.teamB]?.shortName ?? fixture.teamB;
        return { kind: "match" as const, id: `${season}:${fixture.id}`, label: `${a}vs${b} · ${formatDisplayDate(fixture.date)}`, terms: `${a}vs${b} ${b}vs${a} ${a}v${b} ${b}v${a}`, fixture, season };
      }),
    ];
    return found.map(option => ({ ...option, terms: normalizeSearchTerms(option.terms) }));
  }, [socialPanel, searchDropdownOpen, teams, props.players, props.events.retirements, searchableMatches]);
  const searchChoices = useMemo(() => {
    const query = normalizeSearchTerms(searchQuery);
    return query ? searchIndex.filter(option => option.terms.includes(query)) : searchIndex;
  }, [searchQuery, searchIndex]);
  const candidates = useMemo(() => {
    const posts = [
      ...fixturePreviews(fixtures, teams, currentDate, currentSeason, teamId),
      ...matchPublications(fixtures, teams, currentDate, currentSeason, props.players, props.events, teamId),
      ...seasonMilestones(fixtures, props.players, currentDate, currentSeason),
      ...eventVoices(props.events, props.players, teams, currentDate, currentSeason),
    ];
    const supporters = props.supporters;
    if (!supporters) return posts;
    const today = currentDate.slice(0, 10);
    const group = [...supporters.groups].sort((a, b) =>
      b.share * (1 + Math.abs(b.happiness - 50) / 50) - a.share * (1 + Math.abs(a.happiness - 50) / 50)
    )[0];
    const event = supporters.eventLedger.filter(entry => entry.date.slice(0, 10) === today && entry.category !== "results")
      .sort((a, b) => Math.abs(b.impact) - Math.abs(a.impact))[0];
    if (event && Math.abs(event.impact) >= 3) {
      const platform = group?.id === "digital" ? "x" : "reddit";
      const categoryTrend = supporters.categoryTrends.find(entry => entry.category === event.category);
      const authors = socialReplyAuthors(teamId, platform);
      const impatient = group?.happiness !== undefined && group.happiness < 50;
      const reactions = event.impact < 0
        ? ["Been a while since I've read a club update and felt better about things.", "That one hurts. I hope there’s a plan for what comes next."]
        : ["Quite happy with that. I’ve been waiting for some good news from the club.", "I’ll take that as a decent bit of news today."];
      posts.push({
        id: `supporter-pulse:${teamId}:${event.id}:${event.category}`,
        username: authors[impatient ? 1 : 0] ?? authors[0],
        platform, publishedAt: today, teamIds: [teamId], tag: "Supporters",
        comment: `${event.title}.\n\n${reactions[impatient ? 0 : 1]}`,
        supporterMood: { teamId, approval: categoryTrend?.score ?? supporters.overallHappiness, trend: categoryTrend?.trend ?? 0, priority: group?.priority },
      });
    }
    return posts.map(post => {
      if (post.supporterMood || post.publishedAt.slice(0, 10) !== today || !post.teamIds?.includes(teamId)) return post;
      const category = /coach|dugout/i.test(post.tag) ? "staff"
        : /captain/i.test(post.tag) ? "leadership"
        : /trade|auction|retention|selection|medical|availability/i.test(post.tag) ? "squad"
        : "results";
      const trend = supporters.categoryTrends.find(entry => entry.category === category)?.trend ?? supporters.trajectory;
      return { ...post, supporterMood: { teamId, approval: supporters.categoryApproval[category], trend, priority: group?.priority } };
    });
  }, [fixtures, teams, currentDate, currentSeason, teamId, props.events, props.players, props.supporters]);
  useEffect(() => {
    if (!saveId) return;
    let cancelled = false;
    const indexed = indexedPosts.current;
    const pending = indexed ? candidates.filter(candidate => {
      const existing = indexed.get(candidate.id);
      return !existing || (!existing.match && candidate.match) || (!existing.teamIds?.length && candidate.teamIds?.length)
        || (!existing.authorTeamId && candidate.authorTeamId) || (!existing.evidence && candidate.evidence) || (!existing.photo && candidate.photo);
    }) : candidates;
    if (indexed && !pending.length) return;
    publishSocialPosts(saveId, pending).then(posts => {
      if (cancelled) return;
      indexedPosts.current = new Map(candidates.map(post => [post.id, post]));
      if (posts.length) setPublicationRevision(value => value + 1);
      setLoadedHistory(true);
    }).catch(() => { if (!cancelled) setStorageFailed(true); });
    return () => { cancelled = true; };
  }, [saveId, candidates]);

  const [publicationRevision, setPublicationRevision] = useState(0);
  const feedKey = JSON.stringify([saveId, activePlatform, currentDate, publicationRevision]);
  const [timeline, setTimeline] = useState<{ key: string; posts: PublishedSocialPost[]; next?: FeedCursor }>({key: "", posts: []});
  const [olderPage, setOlderPage] = useState<{ key: string; cursor: FeedCursor }>();
  const feedEnd = useRef<HTMLDivElement>(null);
  const cursor = olderPage?.key === feedKey ? olderPage.cursor : undefined;
  useEffect(() => {
    if (!saveId) return;
    let active = true;
    readSocialFeedPage(saveId, activePlatform, currentDate, cursor).then(page => {
      if (!active) return;
      const selected = selectSocialFeed(page.posts, activePlatform, currentDate, teamId);
      setTimeline(prior => ({key: feedKey, posts: cursor && prior.key === feedKey ? mergeSocialPosts(prior.posts, selected) : selected, next: page.next}));
      if (selected.length) setPublished(prior => mergeSocialPosts(prior, selected));
      setStorageFailed(false);
    }).catch(() => { if (active) setStorageFailed(true); });
    return () => { active = false; };
  }, [feedKey, cursor, saveId, activePlatform, currentDate, teamId]);
  useEffect(() => {
    const element = feedEnd.current;
    if (!element || socialPanel !== "feed" || timeline.key !== feedKey || !timeline.next) return;
    const next = timeline.next;
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) { observer.disconnect(); setOlderPage({key: feedKey, cursor: next}); }
    }, {rootMargin: "240px"});
    observer.observe(element);
    return () => observer.disconnect();
  }, [timeline, feedKey, socialPanel]);

  const feed = useMemo(() => ({
    ...derivePhase(teamId, fixtures, currentDate),
    posts: saveId ? timeline.key === feedKey ? timeline.posts : [] : selectSocialFeed(candidates, activePlatform, currentDate, teamId),
  }), [saveId, timeline, feedKey, candidates, activePlatform, currentDate, fixtures, teamId]);
  const trending = useMemo(() => {
    const counts = new Map<string, number>();
    feed.posts.forEach((post) => counts.set(post.tag, (counts.get(post.tag) ?? 0) + 1));
    return Array.from(counts.entries())
      .filter((entry) => entry[1] > 1)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8);
  }, [feed.posts]);
  const visiblePosts = selectedTrend ? feed.posts.filter((post) => post.tag.toLowerCase() === selectedTrend.toLowerCase()) : feed.posts;
  const switcher = <div className="sticky top-4 z-50 ml-auto flex w-fit max-w-[calc(100%-1rem)] items-center gap-1 overflow-hidden rounded-full border border-white/15 bg-black/80 p-1 shadow-2xl backdrop-blur-md">
    {(["x", "reddit", "instagram"] as const).map((platform) => <button key={platform} onClick={() => switchPlatform(platform)} aria-label={`Open ${platform}`} className={`flex size-9 items-center justify-center rounded-full transition ${activePlatform === platform ? "bg-white text-black" : "text-white/65 hover:bg-white/15 hover:text-white"}`}><PlatformLogo platform={platform} size={17} /></button>)}
  </div>;
  const empty = <div className="border border-dashed border-white/15 p-10 text-center text-sm text-white/55">{storageFailed ? "Social history could not be loaded." : saveId && !loadedHistory ? "Loading social history…" : "Coverage begins when the fixture list is announced."}</div>;
  const allRoots = saveId ? published : mergeSocialPosts(candidates, exploredPosts);
  const rootsById = useMemo(() => new Map(allRoots.map(post => [post.id, post])), [allRoots]);
  function chooseSearchTarget(target: SocialSearchTarget) {
    setSearchDropdownOpen(false);
    setSocialPanel("explore");
    const request = ++searchRequest.current;
    setSearchTarget(target);
    setSearchBusy(true);
    setSearchError(false);
    setExploredPosts([]);
    window.setTimeout(async () => {
      if (request !== searchRequest.current) return;
      try {
        const archivedFigures = new Map<string, { batting?: RegExpExecArray | null; bowling?: RegExpExecArray | null }>();
        if (target.kind === "player") for (const archive of props.archivedSeasons ?? []) {
          for (const entry of archive.playerMatchLogs?.[target.id] ?? []) {
            const row = entry as { id?: string; batting?: string; bowling?: string } | null;
            if (!row?.id) continue;
            const batting = /^(\d+) \((\d+)\)$/.exec(row.batting ?? "");
            const bowling = /^(\d+)\/(\d+) \(/.exec(row.bowling ?? "");
            if (batting || bowling) archivedFigures.set(`${archive.season}:${row.id}`, { batting, bowling });
          }
        }
        const matches = target.kind === "match" && target.fixture && target.season !== undefined
          ? [{ fixture: target.fixture, season: target.season }]
          : searchableMatches.filter(({ fixture, season }) => fixture.played && fixture.date! <= currentDate && (target.kind === "team"
            ? [fixture.teamA, fixture.teamB].includes(target.id)
            : archivedFigures.has(`${season}:${fixture.id}`) || fixture.simulation?.innings.some(innings => innings.batting.some(row => row.id === target.id && !row.didNotBat)
              || innings.bowling.some(row => row.id === target.id)) || [fixture.scorecard?.inningsA, fixture.scorecard?.inningsB].some(innings =>
                innings?.batting.some(row => row.id === target.id && row.runs !== undefined)
                || innings?.bowling.some(row => row.id === target.id))));
        const selected = socialSearchHistory(matches.map(row => ({ ...row, date: row.fixture.date })), 8, 4);
        const generated: PublishedSocialPost[] = [];
        for (const { fixture, season } of selected) {
          const focus = target.kind === "team" ? target.id : fixture.teamA;
          if (target.kind !== "player") {
            generated.push(...matchPublications([fixture], teams, currentDate, season, props.players, props.events, focus));
            if (!fixture.played) generated.push(...fixturePreviews(fixtures, teams, currentDate, season, focus)
              .filter(post => post.id.startsWith(`match:${season}:${fixture.id}:`)));
            continue;
          }
          const simulated = fixture.simulation?.innings;
          const scorecard = [fixture.scorecard?.inningsA, fixture.scorecard?.inningsB];
          const bat = simulated?.flatMap(i => i.batting).find(row => row.id === target.id && !row.didNotBat)
            ?? scorecard.flatMap(i => i?.batting ?? []).find(row => row.id === target.id && row.runs !== undefined);
          const bowl = simulated?.flatMap(i => i.bowling).find(row => row.id === target.id)
            ?? scorecard.flatMap(i => i?.bowling ?? []).find(row => row.id === target.id);
          const logged = archivedFigures.get(`${season}:${fixture.id}`);
          const runs = bat?.runs ?? Number(logged?.batting?.[1]);
          const balls = bat?.balls ?? Number(logged?.batting?.[2]);
          const batting = Number.isFinite(runs) && Number.isFinite(balls) && (runs > 0 || balls > 0);
          const figures = [
            batting ? `${runs} off ${balls}` : undefined,
            bowl?.wickets !== undefined && bowl.runsConceded !== undefined ? `${bowl.wickets}/${bowl.runsConceded}`
              : logged?.bowling ? `${logged.bowling[1]}/${logged.bowling[2]}` : undefined,
          ].filter(Boolean).join(" and ");
          if (!figures || !fixture.date) continue;
          const pair = `${teams[fixture.teamA]?.shortName ?? fixture.teamA} v ${teams[fixture.teamB]?.shortName ?? fixture.teamB}`;
          const id = `match:${season}:${fixture.id}:explore:${target.id}`;
          const summary = `${target.label} recorded ${figures} in ${pair}.`;
          generated.push(
            { id: id + ":x", platform: "x", username: batting ? "The Crease Report" : "The Bowling Ledger", comment: summary, tag: batting ? "BattingStats" : "BowlingStats", publishedAt: fixture.date, teamIds: [fixture.teamA, fixture.teamB] },
            { id: id + ":reddit", platform: "reddit", username: "r/IPLMatchThreads", comment: `${summary}\n\n${batting ? "How would you judge that innings given the rest of the scorecard?" : "What did this spell give the captain in that match?"}`, tag: batting ? "BattingStats" : "BowlingStats", publishedAt: fixture.date, teamIds: [fixture.teamA, fixture.teamB] },
            { id: id + ":instagram", platform: "instagram", username: "IPL Match Desk", comment: summary, tag: batting ? "BattingStats" : "BowlingStats", publishedAt: fixture.date, teamIds: [fixture.teamA, fixture.teamB], graphic: { title: target.label, detail: `${figures} · ${pair}` } },
          );
        }
        const normalize = (text: string) => " " + text.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim() + " ";
        const playerName = normalize(target.label);
        const matchesPost = (post: PublishedSocialPost) => {
          if (post.publishedAt.slice(0, 10) > currentDate.slice(0, 10)) return false;
          if (target.kind === "match") return post.id.startsWith(`match:${target.id}:`);
          if (target.kind === "team") return !!post.teamIds?.includes(target.id);
          return post.evidence?.playerId === target.id || normalize(`${post.username} ${post.comment} ${post.graphic?.title ?? ""} ${post.graphic?.detail ?? ""}`).includes(playerName);
        };
        const existing = saveId ? await searchSocialRoots(saveId, target, matchesPost) : allRoots.filter(matchesPost);
        const saved = saveId && generated.length ? await publishSocialPosts(saveId, generated) : generated;
        if (request !== searchRequest.current) return;
        setPublished(current => mergeSocialPosts(current, [...existing, ...saved]));
        setExploredPosts(mergeSocialPosts(existing, saved));
      } catch {
        if (request === searchRequest.current) setSearchError(true);
      } finally {
        if (request === searchRequest.current) setSearchBusy(false);
      }
    }, 0);
  }
  const [replyRevision, setReplyRevision] = useState(0);
  const [responseIds, setResponseIds] = useState<string[]>([]);
  useEffect(() => {
    if (!saveId) return;
    let active = true;
    readResponseIds(saveId,currentDate).then(ids => { if (active) setResponseIds(ids); }).catch(() => { if (active) setStorageFailed(true); });
    return () => { active = false; };
  }, [saveId, currentDate, replyRevision]);
  useEffect(() => {
    if (!saveId || !["bookmarks","profile","conversations","notifications"].includes(socialPanel)) return;
    let active = true;
    async function loadPanel() {
      const posts = socialPanel === "bookmarks"
        ? await readSocialIds(saveId,Object.keys(reactions).filter(id => reactions[id].saved))
        : await readSocialActivity(saveId,socialPanel === "notifications" ? "response" : "manager",currentDate);
      const replies = posts.filter(post => post.parentId);
      const parents = await readSocialIds(saveId,replies.map(post => post.rootId ?? post.parentId!));
      if (!active) return;
      setPublished(current => mergeSocialPosts(current,[...posts.filter(post => !post.parentId),...parents]));
      if (replies.length) setPublishedReplies(current => mergeSocialPosts(current,replies));
    }
    void loadPanel().catch(() => { if (active) setStorageFailed(true); });
    return () => { active = false; };
  }, [saveId, socialPanel, currentDate, reactions, replyRevision]);
  const bookmarkedPosts = useMemo(() => {
    if (socialPanel !== "bookmarks") return [];
    return Object.entries(reactions).flatMap(([id, reaction]) => {
      if (!reaction.saved) return [];
      const post = rootsById.get(id);
      return post?.platform === activePlatform && post.publishedAt.slice(0, 10) <= currentDate.slice(0, 10) ? [post] : [];
    }).sort((a, b) => (reactions[b.id]?.savedAt ?? 0) - (reactions[a.id]?.savedAt ?? 0)
      || b.publishedAt.localeCompare(a.publishedAt));
  }, [socialPanel, reactions, rootsById, activePlatform, currentDate]);
  const managerPosts = useMemo(() => {
    if (socialPanel !== "profile") return [];
    return allRoots.filter(post => post.platform === activePlatform && isManagerSocialEntry(post)
      && post.publishedAt.slice(0, 10) <= currentDate.slice(0, 10)).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }, [socialPanel, allRoots, activePlatform, currentDate]);
  const thread = threadId ? rootsById.get(threadId) : undefined;
  const savedReplies = useMemo(() => {
    const byPost = new Map<string, { simulated: PublishedSocialPost[]; manager: PublishedSocialPost[]; responses: PublishedSocialPost[] }>();
    for (const post of publishedReplies) {
      if (!post.parentId || post.publishedAt.slice(0, 10) > currentDate.slice(0, 10)) continue;
      const rootId = post.rootId ?? post.parentId;
      const group = byPost.get(rootId) ?? { simulated: [], manager: [], responses: [] };
      (isManagerSocialEntry(post) ? group.manager : post.respondsToManager ? group.responses : group.simulated).push(post);
      byPost.set(rootId, group);
    }
    return byPost;
  }, [publishedReplies, currentDate]);
  const conversationEntries = useMemo(() => publishedReplies.filter(post =>
    post.publishedAt.slice(0, 10) <= currentDate.slice(0, 10) && (post.respondsToManager || isManagerSocialEntry(post))
    && post.rootId && rootsById.has(post.rootId),
  ).sort((a, b) => b.publishedAt.localeCompare(a.publishedAt)), [publishedReplies, currentDate, rootsById]);
  const unreadReplies = responseIds.filter(id => !reactions[id]?.read).length;
  const [replyCounts, setReplyCounts] = useState<Record<string, number[]>>({});
  const previousCounts = useRef<{key: string; values: Record<string, number[]>}>();
  const countPosts = socialPanel === "feed" ? feed.posts : socialPanel === "bookmarks" ? bookmarkedPosts : socialPanel === "explore" ? exploredPosts : managerPosts;
  useEffect(() => {
    if (!saveId || !countPosts.length) return;
    let active = true;
    const key = JSON.stringify([saveId, currentDate, replyRevision]);
    const known = previousCounts.current?.key === key ? previousCounts.current.values : {};
    const missing = countPosts.filter(post => !known[post.id]).map(post => post.id);
    if (!missing.length) return;
    readEngagementCounts(saveId, missing, currentDate).then(counts => {
      if (!active) return;
      const values = { ...known, ...counts };
      previousCounts.current = { key, values };
      setReplyCounts(values);
    }).catch(() => { if (active) setStorageFailed(true); });
    return () => { active = false; };
  },[saveId,countPosts,currentDate,replyRevision]);
  function getPostEngagement(post: PublishedSocialPost) {
    const base = socialEngagement(post, currentDate);
    const saved = savedReplies.get(post.id);
    return {
      ...base,
      replies: Math.max(base.replies, saved?.simulated.length ?? 0, replyCounts[post.id]?.[0] ?? 0) + Math.max(saved?.manager.length ?? 0, replyCounts[post.id]?.[1] ?? 0) + Math.max(saved?.responses.length ?? 0, replyCounts[post.id]?.[2] ?? 0),
    };
  }
  const savedThread = thread ? savedReplies.get(thread.id) : undefined;
  const savedThreadRef = useRef(savedThread);
  savedThreadRef.current = savedThread;
  useEffect(() => {
    if (!thread) return;
    let cancelled = false;
    setThreadError(false);
    const root = thread;
    let savedThread = savedThreadRef.current;
    const metrics = socialEngagement(root, root.publishedAt);
    function create() {
      const storedReactions = readReactions(reactionKey);
      const old = savedThread?.simulated ?? [];
      const preserved = [...old, ...legacySelectedSocialReplies(root, old, teamId, metrics.selected)]
        .filter(reply => storedReactions[reply.id] && Object.values(storedReactions[reply.id]).some(Boolean));
      const count = root.platform === "reddit" ? Math.min(metrics.replies, 10) : metrics.selected;
      return [...preserved, ...createSocialReplies(root, teamId, Math.max(0, count - preserved.length))];
    }
    const reconcile = (replies: PublishedSocialPost[]) => {
      const storedReactions = readReactions(reactionKey);
      const managerTargets = new Set(savedThread?.manager.map(reply => reply.parentId));
      const current = repairDetachedSocialReplies(root, reconcileSocialMatchAudience(root, replies), id =>
        managerTargets.has(id) || Object.values(storedReactions[id] ?? {}).some(Boolean),
      );
      if (socialEngagement(root, currentDate).replies < 25) return current;
      return extendSocialReplies(root, current, teamId, readableSocialReplyCount(root, currentDate));
    };
    const load = async () => {
      if (!saveId) return reconcile(create());
      const rows = (await readThreadReplies(saveId,root.id)).filter(row => row.publishedAt.slice(0,10) <= currentDate.slice(0,10));
      if (cancelled) return [];
      savedThread = {manager: rows.filter(isManagerSocialEntry), responses: rows.filter(row => row.respondsToManager), simulated: rows.filter(row => !isManagerSocialEntry(row) && !row.respondsToManager)};
      if (rows.length) setPublishedReplies(current => mergeSocialPosts(current,rows));
      return readOrCreateSocialThread(saveId,root.id,create,reconcile);
    };
    load().then(posts => {
      if (!cancelled) setConversation({ id: root.id, posts });
    }, () => {
      if (!cancelled) setThreadError(true);
    });
    return () => { cancelled = true; };
  }, [thread, reactionKey, saveId, teamId, currentDate, threadAttempt]);
  const replies = useMemo(() => {
    if (!thread) return [];
    const stored = conversation?.id === thread.id ? conversation.posts : savedThread?.simulated ?? [];
    return [...stored, ...(savedThread?.manager ?? []), ...(savedThread?.responses ?? [])];
  }, [thread, conversation, savedThread]);
  const replyTree = useMemo(() => {
    const tree = new Map<string, PublishedSocialPost[]>();
    for (const reply of replies) {
      if (!reply.parentId) continue;
      const siblings = tree.get(reply.parentId) ?? [];
      siblings.push(reply);
      tree.set(reply.parentId, siblings);
    }
    return tree;
  }, [replies]);
  const threadDialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = threadDialog.current;
    if (thread && dialog && !dialog.open) dialog.showModal();
  }, [thread]);

  useEffect(() => {
    if (!thread || !highlightReply || conversation?.id !== thread.id) return;
    const selected = replies.find(post => post.id === highlightReply);
    if (!selected) return;
    const ancestors = socialReplyBranch(thread, selected, replies).slice(1);
    if (ancestors.length) setBranches(current => Object.assign({}, current, Object.fromEntries(ancestors.map(post => [post.id, true]))));
    const frame = requestAnimationFrame(() => {
      const row = document.getElementById(`comment-${highlightReply}`);
      row?.focus({ preventScroll: true });
      row?.scrollIntoView({ block: "center" });
    });
    return () => cancelAnimationFrame(frame);
  }, [thread, highlightReply, conversation, replies]);

  function openThread(id: string) {
    if (threadId !== id) {
      setDraft("");
      setReplyTarget(undefined);
      setBranches({});
      setConversation(undefined);
    }
    setReplyError(false);
    setHighlightReply(undefined);
    setThreadId(id);
  }

  function openConversationEntry(post: PublishedSocialPost) {
    if (!post.rootId || !rootsById.has(post.rootId) || sendingRef.current) return;
    switchPlatform(post.platform);
    setSelectedTrend(null);
    openThread(post.rootId);
    setHighlightReply(post.id);
    if (post.respondsToManager && !reactions[post.id]?.read) updateReaction(post.id, current => ({ ...current, read: true }));
  }

  function switchPlatform(platform: SocialPlatform) {
    if (platform === activePlatform) return;
    setActivePlatform(platform);
    setProfileTab(platform === "reddit" ? "overview" : "posts");
    setSelectedTrend(null);
  }

  const replyEntities = useMemo(() => {
    if (!thread) return undefined;
    const people = new Map<string, ReplyEntity>();
    for (const player of Object.values(props.players)) people.set(player.id, { id: player.id, name: player.name, kind: "player" });
    for (const player of props.events.retirements) {
      if (!people.has(player.playerId)) people.set(player.playerId, { id: player.playerId, name: player.name, kind: "player" });
    }
    for (const item of Object.values(props.events.staff.contracts)) {
      if (!people.has(item.staffId)) people.set(item.staffId, { id: item.staffId, name: item.fullName, kind: "staff" });
    }
    for (const team of Object.values(teams)) people.set(team.id, { id: team.id, name: team.name, aliases: [team.id, team.shortName, team.city], kind: "team" });
    return buildReplyEntityIndex(Array.from(people.values()));
  }, [Boolean(thread), props.players, props.events.retirements, props.events.staff.contracts, teams]);

  const compactMatch = useMemo(() => {
    const identity = /^match:(\d+):([^:]+):/.exec(thread?.id ?? "");
    if (!identity) return undefined;
    const season = Number(identity[1]);
    const source = season === currentSeason ? fixtures : props.archivedSeasons?.find(row => row.season === season)?.fixtures;
    const fixture = source?.find((row): row is Pick<SocialFixture, "id" | "played" | "date" | "simulation"> => {
      if (!row || typeof row !== "object") return false;
      const item = row as Partial<SocialFixture>;
      return item.id === identity[2] && item.played === true && typeof item.date === "string"
        && item.date.slice(0, 10) === thread?.publishedAt.slice(0, 10);
    });
    return fixture?.simulation;
  }, [thread, fixtures, currentSeason, props.archivedSeasons]);
  const [detailedMatch, setDetailedMatch] = useState<{ archiveId: string; simulation: MatchSimulationRecord }>();
  useEffect(() => {
    if (!compactMatch || !props.matchArchiveId || hasArchivedDeliveries(compactMatch) || !thread?.id.startsWith(`match:${currentSeason}:`)) return;
    const archiveId = props.matchArchiveId;
    let cancelled = false;
    void loadMatchSimulations(archiveId, [compactMatch.fixtureId]).then(records => {
      const simulation = records[compactMatch.fixtureId];
      if (!cancelled && simulation) setDetailedMatch({ archiveId, simulation });
    }).catch(() => { /* The compact scorecard remains available. */ });
    return () => { cancelled = true; };
  }, [compactMatch, currentSeason, props.matchArchiveId, thread?.id]);
  const matchEvidence = detailedMatch && detailedMatch.archiveId === props.matchArchiveId
    && detailedMatch.simulation.fixtureId === compactMatch?.fixtureId ? detailedMatch.simulation : compactMatch;
  const matchPlayerIds = useMemo(() => matchEvidence ? new Set(matchEvidence.innings.flatMap(innings => [
    ...innings.batting.map(row => row.id), ...innings.bowling.map(row => row.id),
  ])) : undefined, [matchEvidence]);

  function interpretDraft(text: string, root: PublishedSocialPost, parent: PublishedSocialPost) {
    const branch = socialReplyBranch(root, parent, replies);
    const interpretation = interpretSocialReply({ text, root, parent, branch, index: replyEntities!, managerTeamId: teamId,
      parentTeamId: socialAuthorClub(parent, Array.from(new Set([...root.teamIds ?? [], teamId]))), matchPlayerIds });
    const evidence = { match: matchEvidence, teamName: (id: string) => teams[id]?.name ?? id };
    return { branch, interpretation, evidence };
  }

  async function sendReply() {
    if (!thread || !draft.trim() || !saveId || !replyEntities || sendingRef.current) return;
    sendingRef.current = true;
    setSending(true);
    setReplyError(false);
    try {
      const reply: PublishedSocialPost = {
        id: crypto.randomUUID(),
        parentId: replyTarget?.id ?? thread.id,
        rootId: thread.id,
        username: managerName,
        authorKind: "manager",
        authorTeamId: teamId,
        comment: draft.trim(),
        publishedAt: currentDate,
        platform: thread.platform,
        tag: thread.tag,
      };
      const parent = replyTarget ?? thread;
      const context = interpretDraft(reply.comment, thread, parent);
      const responses = planManagerResponses({ manager: reply, parent, root: thread, ...context, managerTeamId: teamId, visibleReplies: replies });
      await publishSocialReply(saveId, reply, responses);
      setPublishedReplies(current => mergeSocialPosts(current, [reply, ...responses]));
      setReplyRevision(value => value + 1);
      setHighlightReply(undefined);
      if (replyTarget) setBranches(current => ({ ...current, [replyTarget.id]: true }));
      setDraft("");
      setReplyTarget(undefined);
    } catch {
      setReplyError(true);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  function votes(id: string, score: number, stacked = false) {
    const vote = reactions[id]?.vote ?? 0;
    return <div className={`flex shrink-0 items-center gap-1 text-xs ${stacked ? "w-8 flex-col" : "gap-2"}`}>
      <button type="button" aria-label="Upvote" aria-pressed={vote === 1} onClick={() => updateReaction(id, current => ({ ...current, vote: current.vote === 1 ? 0 : 1 }))} className={vote === 1 ? "text-[#ff622e]" : "hover:text-[#ff622e]"}>▲</button>
      <span className="whitespace-nowrap font-space-mono" aria-label={`${score + vote} points`}>{(score + vote).toLocaleString("en-GB")}</span>
      <button type="button" aria-label="Downvote" aria-pressed={vote === -1} onClick={() => updateReaction(id, current => ({ ...current, vote: current.vote === -1 ? 0 : -1 }))} className={vote === -1 ? "text-[#91aaff]" : "hover:text-[#91aaff]"}>▼</button>
    </div>;
  }

  function like(id: string, base: number, iconOnly = false, iconSize = iconOnly ? 23 : 16) {
    const liked = reactions[id]?.liked ?? false;
    const count = (base + Number(liked)).toLocaleString("en-GB");
    return <button type="button" aria-label={`${liked ? "Unlike" : "Like"} (${count})`} aria-pressed={liked} onClick={() => updateReaction(id, current => ({ ...current, liked: !current.liked }))} className={`inline-flex items-center gap-1.5 ${liked ? "text-pink-400" : "hover:text-pink-300"}`}>
      <Heart size={iconSize} fill={liked ? "currentColor" : "none"} />
      {!iconOnly && count}
    </button>;
  }

  function bookmark(postId: string, size = 16) {
    const saved = Boolean(reactions[postId]?.saved);
    return <button type="button" aria-label={saved ? "Remove bookmark" : "Bookmark post"} aria-pressed={saved} onClick={() => updateReaction(postId, current => ({
      ...current, saved: !current.saved, savedAt: current.saved ? undefined : Date.now(),
    }))} className={saved ? "text-sky-400" : "hover:text-sky-300"}>
      <Bookmark size={size} fill={saved ? "currentColor" : "none"} />
    </button>;
  }

  async function sharePost(post: PublishedSocialPost) {
    try {
      await navigator.clipboard.writeText(`${post.username}\n\n${formatDateKeysInText(post.comment)}`);
      if (activePlatform !== "x") updateReaction(post.id, current => ({ ...current, shared: true }));
      setShareFeedback({ id: post.id, copied: true });
    } catch {
      setShareFeedback({ id: post.id, copied: false });
    }
  }

  function postActions(post: PublishedSocialPost, inThread = false, metrics = getPostEngagement(post)) {
    const shared = Boolean(reactions[post.id]?.shared);
    const replies = metrics.replies.toLocaleString("en-GB");
    const replyLabel = activePlatform === "x"
      ? `${replies} ${metrics.replies === 1 ? "reply" : "replies"}`
      : `${replies} ${metrics.replies === 1 ? "comment" : "comments"}`;
    const feedback = shareFeedback?.id === post.id && (inThread || threadId !== post.id)
      ? <p role="status" className="mt-1 text-xs text-white/65">{shareFeedback.copied ? "Post copied" : "Could not copy post"}</p>
      : null;

    if (activePlatform === "instagram") {
      const likes = metrics.likes + Number(Boolean(reactions[post.id]?.liked));
      return <>
        <div className="mt-3 flex items-center justify-between text-white/90">
          <div className="flex items-center gap-4">
            {like(post.id, metrics.likes, true)}
            {!inThread && <button type="button" aria-label={`Open comments (${replyLabel})`} onClick={() => openThread(post.id)} className="hover:text-white/65"><MessageCircle size={23} /></button>}
            <button type="button" aria-label="Copy post to share" onClick={() => void sharePost(post)} className="hover:text-white/65"><Send size={22} /></button>
          </div>
          {bookmark(post.id, 23)}
        </div>
        <p className="mt-2 text-sm font-semibold">{likes.toLocaleString("en-GB")} {likes === 1 ? "like" : "likes"}</p>
        {inThread && <p className="mt-1 text-sm text-white/60">{replyLabel}</p>}
        {feedback}
      </>;
    }

    if (activePlatform === "reddit") return <>
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs font-semibold text-white/75">
        {inThread && votes(post.id, metrics.likes)}
        {inThread ? <span className="px-2">{replyLabel}</span> : (
          <button type="button" onClick={() => openThread(post.id)} className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20">
            <MessageCircle size={15} /> {replyLabel}
          </button>
        )}
        <button type="button" onClick={() => void sharePost(post)} aria-label="Copy post to share" className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5 hover:bg-white/20">
          <Share2 size={14} /> Share
        </button>
        <div className="ml-1">{bookmark(post.id)}</div>
      </div>
      {feedback}
    </>;

    return <>
      <div className="mt-3 flex w-full items-center justify-between gap-2 text-xs tabular-nums text-white/55">
        {inThread ? <span aria-label={replyLabel} className="inline-flex items-center gap-1.5"><MessageCircle size={16} /> {replies}</span> : (
          <button type="button" aria-label={replyLabel} onClick={() => openThread(post.id)} className="inline-flex items-center gap-1.5 hover:text-sky-400">
            <MessageCircle size={16} /> {metrics.replies > 0 && replies}
          </button>
        )}
        <details className="relative">
          <summary aria-label={`${shared ? "Reposted" : "Repost"} (${metrics.shares + Number(shared)})`} className={`flex cursor-pointer list-none items-center gap-1.5 hover:text-emerald-400 [&::-webkit-details-marker]:hidden ${shared ? "text-emerald-400" : ""}`}>
            <Repeat2 size={17} /> {(metrics.shares + Number(shared)).toLocaleString("en-GB")}
          </summary>
          <button type="button" onClick={event => {
            updateReaction(post.id, current => ({ ...current, shared: !current.shared }));
            event.currentTarget.closest("details")?.removeAttribute("open");
          }} className="absolute left-1/2 top-full z-20 mt-2 -translate-x-1/2 whitespace-nowrap rounded-lg border border-white/20 bg-[#16181c] px-3 py-2 text-white shadow-lg hover:bg-[#252931]">
            {shared ? "Undo repost" : "Repost"}
          </button>
        </details>
        {like(post.id, metrics.likes)}
        <div className="flex items-center gap-3 sm:gap-4">
          {bookmark(post.id)}
          <button type="button" aria-label="Copy post to share" onClick={() => void sharePost(post)} className="hover:text-sky-400"><Share2 size={16} /></button>
        </div>
      </div>
      {feedback}
    </>;
  }

  function postPhoto(post: PublishedSocialPost) {
    const event = socialPhoto(post);
    return event && <PublicationPhoto story={post.id} event={event} players={props.players} teams={props.teams} />;
  }

  function instagramMedia(post: PublishedSocialPost, large = false) {
    const fallback = <div className={`flex min-h-48 flex-col items-center justify-center gap-3 bg-gradient-to-br from-[#241329] via-[#321328] to-[#19152d] overflow-y-auto px-3 py-3 text-center ${large ? "h-full min-h-0" : ""}`}>
      {post.graphic && <Image size={large ? 40 : 28} aria-hidden="true" />}
      <p className={`font-semibold text-white/90 ${large ? "text-xl" : "text-sm"}`}>{formatDateKeysInText(post.graphic?.title ?? post.comment)}</p>
      {post.graphic?.detail && <p className="text-xs text-white/60">{formatDateKeysInText(post.graphic.detail)}</p>}
    </div>;
    return <PublicationPhoto edgeToEdge fallback={fallback} story={post.id} event={socialPhoto(post)} players={props.players} teams={props.teams} />;
  }

  function replyComposer(platform: SocialPlatform, target?: PublishedSocialPost) {
    const isX = platform === "x";
    const isInstagram = platform === "instagram";
    const label = `${isX ? "Reply" : "Comment"} as ${managerName}`;
    const fieldId = target ? "social-reply-" + target.id : "social-reply";
    const preview = inspectReply && developerTools && replyEntities && thread && draft.trim() && (target || !replyTarget)
      ? interpretDraft(draft, thread, target ?? thread) : undefined;
    return <form className={`px-4 py-3 ${isInstagram ? "shrink-0 border-t border-white/10" : isX ? "border-y border-white/10" : "rounded-xl border border-white/15 bg-white/[0.03]"}`} onSubmit={event => { event.preventDefault(); void sendReply(); }}>
      <label className="sr-only" htmlFor={fieldId}>{label}</label>
      {target && <div className="mb-2 flex items-center justify-between gap-2 text-xs text-white/65">
        <span>Replying to {socialAuthorName(target)}</span>
        <button type="button" disabled={sending} className="hover:text-white" onClick={() => { setReplyTarget(undefined); setDraft(""); }}>Cancel</button>
      </div>}
      <div className={`flex gap-3 ${isInstagram ? "items-center" : "items-start"}`}>
        {isX && <SocialAccountAvatar username={managerName} size={36} fallbackClassName="bg-white text-sm text-black" />}
        {isInstagram && <Smile size={22} className="shrink-0 text-white/65" aria-hidden="true" />}
        <textarea id={fieldId} autoFocus={Boolean(target)} placeholder={isX ? "Post your reply" : isInstagram ? "Add a comment…" : "Join the discussion"} value={target || !replyTarget ? draft : ""} onChange={event => setDraft(event.target.value)} disabled={sending || Boolean(replyTarget && !target)} rows={isInstagram ? 1 : 2} maxLength={2000} className={`min-w-0 flex-1 bg-transparent py-1 text-sm text-white outline-none placeholder:text-white/50 ${isInstagram ? "resize-none" : "resize-y"}`} />
        {platform !== "reddit" && <button type="submit" disabled={sending || !draft.trim() || !saveId || Boolean(replyTarget && !target)} className={`shrink-0 rounded-full px-3 py-1.5 text-sm font-semibold disabled:opacity-40 ${isX ? "bg-sky-600" : "text-sky-400"}`}>
          {sending ? "Posting…" : isX ? "Reply" : "Post"}
        </button>}
      </div>
      {platform === "reddit" && <div className="mt-1 flex justify-end"><button type="submit" disabled={sending || !draft.trim() || !saveId || Boolean(replyTarget && !target)} className="rounded-full bg-[#b93308] px-4 py-1.5 text-sm font-semibold disabled:opacity-40">{sending ? "Posting…" : "Comment"}</button></div>}
      {replyError && <p role="alert" className="mt-2 text-xs text-rose-300">Your reply could not be saved. Try again.</p>}
      {developerTools && (target || !replyTarget) && <div className="mt-2 text-xs text-white/70">
        <button type="button" aria-expanded={inspectReply} onClick={() => setInspectReply(value => !value)} className="rounded border border-white/20 px-2 py-1 hover:border-white/60">Inspect interpretation</button>
        {preview && thread && <dl className="mt-2 space-y-1 rounded-lg bg-white/10 p-3">
          <div><dt className="inline font-bold">Parent </dt><dd className="inline">{socialAuthorName(target ?? thread)} · {preview.branch.length} preceding {preview.branch.length === 1 ? "comment" : "comments"}</dd></div>
          <div><dt className="inline font-bold">Tone </dt><dd className="inline">{preview.interpretation.tone}</dd></div>
          {preview.interpretation.points.map((point, index) => <div key={index} className="mt-1 border-t border-white/15 pt-1">
            <dt className="font-bold">{point.intent} · {point.aspect} · {point.confidence}</dt>
            <dd>Offline classifier · {classifyReplyText(point.text)?.intent ?? "No confident prediction"}{point.learnedIntent ? " · Used in interpretation" : ""}</dd>
            <dd>{[point.subject?.name, point.team?.name, point.otherTeam?.name, point.candidates?.map(candidate => candidate.name).join(" or "), point.recipient === "manager" ? "About the manager" : point.recipient === "parentAuthor" ? "Addressed to the commenter" : point.recipient === "supporters" ? "About the supporters" : undefined, point.action, point.decisionTiming === "past" ? "Past decision" : undefined, point.position ? `No. ${point.position}` : undefined, point.pricePremiumCr !== undefined ? `Claims ₹${point.pricePremiumCr} Cr over value` : undefined, point.negated ? "Negated" : undefined, point.hypothetical ? "Hypothetical" : undefined, point.quoted || point.reported ? "Refers to someone else's statement" : undefined].filter(Boolean).join(" · ")}</dd>
            {point.factQuestion && <dd>{conversationFact(point, thread, preview.evidence) ?? "No verified answer for this question."}</dd>}
          </div>)}
        </dl>}
      </div>}
    </form>;
  }

  function threadReplies(platform: SocialPlatform) {
    const isInstagram = platform === "instagram";
    const rootId = thread?.id ?? "";
    const top = replyTree.get(rootId) ?? [];
    const busy = conversation?.id !== rootId && !threadError;
    function showRedditReplies(items: PublishedSocialPost[], depth = 0): ReactNode {
      const nested = depth > 0;
      return <ol className={nested ? depth <= 4 ? "ml-[11px]" : "ml-[5px]" : "divide-y divide-white/10"}>
        {items.map(reply => {
          const username = socialAuthorName(reply);
          const children = replyTree.get(reply.id) ?? [];
          const expanded = children.length > 0 && (branches[reply.id] ?? depth < 2);
          return <li key={reply.id} id={`comment-${reply.id}`} tabIndex={-1} className={`${highlightReply === reply.id ? "bg-white/10 outline-none" : ""} ${nested
            ? "relative pl-3 before:pointer-events-none before:absolute before:inset-y-0 before:left-0 before:border-l before:border-white/25 last:before:bottom-auto last:before:h-[21px] after:pointer-events-none after:absolute after:left-0 after:top-[21px] after:w-3 after:border-t after:border-white/25"
            : "py-1.5"}`}>
            <div className="relative">
              {expanded && <span aria-hidden="true" className={`pointer-events-none absolute bottom-0 top-[36px] border-l border-white/25 ${depth < 4 ? "left-[11px]" : "left-[5px]"}`} />}
              <article className="grid grid-cols-[22px_minmax(0,1fr)] gap-x-2.5 py-2.5">
                <SocialAccountAvatar username={username} size={22} fallbackClassName="bg-white/10 text-[10px] text-white" />
                <div className="min-w-0">
                  <div className="flex min-h-[22px] flex-wrap items-center gap-x-2 text-xs">
                    <span className="break-all font-semibold text-white/90">{username}<PersonBadge tag={reply.tag} /></span>
                    <time className="text-white/50">· {formatSocialTimestamp(reply.publishedAt, currentDate, platform)}</time>
                  </div>
                  <p className="mt-0.5 whitespace-pre-wrap break-words text-sm leading-5 text-white/90">{formatDateKeysInText(reply.comment)}</p>
                  <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-white/60">
                    {votes(reply.id, socialReplyLikes(reply))}
                    <button type="button" disabled={sending} onClick={() => { setReplyTarget(reply); setReplyError(false); setDraft(""); }} className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-white/10 hover:text-white">
                      <MessageCircle size={13} aria-hidden="true" /> Reply
                    </button>
                    {children.length > 0 && <button type="button" aria-expanded={expanded} onClick={() => setBranches(current => ({ ...current, [reply.id]: !expanded }))} className="inline-flex items-center gap-1 rounded-full px-2 py-1 hover:bg-white/10 hover:text-white">
                      <ChevronDown size={13} aria-hidden="true" className={expanded ? "rotate-180" : ""} />
                      {expanded ? "Hide replies" : `Show ${children.length} ${children.length === 1 ? "reply" : "replies"}`}
                    </button>}
                  </div>
                  {replyTarget?.id === reply.id && <div className="mt-2">{replyComposer("reddit", reply)}</div>}
                </div>
              </article>
            </div>
            {expanded && showRedditReplies(children, depth + 1)}
          </li>;
        })}
      </ol>;
    }

    function showFlatReplies(items: PublishedSocialPost[], depth = 0): ReactNode {
      return items.map(reply => {
        const username = socialAuthorName(reply);
        const date = formatSocialTimestamp(reply.publishedAt, currentDate, platform);
        const baseLikes = socialReplyLikes(reply);
        const likes = baseLikes + Number(Boolean(reactions[reply.id]?.liked));
        const children = replyTree.get(reply.id) ?? [];
        const expanded = branches[reply.id] ?? children.some(child => child.respondsToManager || isManagerSocialEntry(child));
        const selectTarget = () => { setReplyTarget(reply); setReplyError(false); setDraft(""); };
        return <div key={reply.id} className={depth > 0 && depth <= 3 ? "ml-5 border-l border-white/15" : ""}>
        <article id={`comment-${reply.id}`} tabIndex={-1} className={`flex items-start gap-3 px-4 py-3 ${platform === "x" ? "border-t border-white/10" : ""} ${highlightReply === reply.id ? "bg-white/10 outline-none" : ""}`}>
          <SocialAccountAvatar username={username} size={platform === "x" ? 36 : 28} fallbackClassName={isInstagram ? "bg-[#3c2543] text-xs text-pink-100" : "bg-white/10 text-xs text-white"} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-baseline gap-x-2 text-sm">
              <span className="font-semibold">{username}<PersonBadge tag={reply.tag} /></span>
              {!isInstagram && <time className="text-xs text-white/50">· {date}</time>}
            </div>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm text-white/90">{formatDateKeysInText(reply.comment)}</p>
            <div className="mt-2 text-xs text-white/55">
              {isInstagram ? <div className="flex flex-wrap items-center gap-3"><time>{date}</time>
                {likes > 0 && <span>{likes} {likes === 1 ? "like" : "likes"}</span>}
                <button type="button" onClick={selectTarget} disabled={sending} className="font-semibold hover:text-white">Reply</button>
              </div> : <div className="flex items-center gap-5">
                <button type="button" aria-label={`Reply to ${username}`} onClick={selectTarget} disabled={sending} className="inline-flex items-center gap-1.5 hover:text-sky-300"><MessageCircle size={14} />{children.length || "Reply"}</button>
                {like(reply.id, baseLikes)}
              </div>}
              {children.length > 0 && <button type="button" aria-expanded={expanded} className="mt-2 block hover:text-white" onClick={() => setBranches(current => ({ ...current, [reply.id]: !expanded }))}>
                {expanded ? "Hide replies" : `View ${children.length} ${children.length === 1 ? "reply" : "replies"}`}
              </button>}
            </div>
          </div>
          {isInstagram && <div className="text-white/55">{like(reply.id, baseLikes, true, 14)}</div>}
        </article>
        {replyTarget?.id === reply.id && !isInstagram && replyComposer(platform, reply)}
        {expanded && children.length > 0 ? showFlatReplies(children, depth + 1) : null}
        </div>;
      });
    }

    return <section aria-label={platform === "x" ? "Selected replies" : "Selected comments"}>
      <h3 className="px-4 py-2 text-xs font-semibold text-white/55">{platform === "x" ? "Selected replies" : "Selected comments"}</h3>
      {busy && <p role="status" className="px-4 pb-4 text-sm text-white/55">Loading conversation…</p>}
      {threadError && <button type="button" className="px-4 pb-4 text-sm text-rose-300" onClick={() => setThreadAttempt(value => value + 1)}>Could not load the conversation. Retry</button>}
      {!busy && !threadError && top.length === 0 && <p className="px-4 pb-4 text-sm text-white/55">{platform === "x" ? "No replies to show yet." : "No comments to show yet."}</p>}
      {platform === "reddit" ? <div className="px-4 pb-3">{showRedditReplies(top)}</div> : showFlatReplies(top)}
    </section>;
  }

  function closeConversation() {
    if (!sendingRef.current) setThreadId(null);
  }

  function renderConversation(rawPost: PublishedSocialPost) {
    const post = { ...rawPost, username: socialAuthorName(rawPost) };
    const date = formatSocialTimestamp(post.publishedAt, currentDate, activePlatform);
    const author = <div className="flex items-center gap-3">
      <SocialAccountAvatar username={post.username} size={activePlatform === "x" ? 40 : 32} fallbackClassName="bg-white/10 text-sm text-white" />
      <div className="min-w-0">
        <p className="break-words text-sm font-bold">{post.username}<PersonBadge tag={post.tag} /></p>
        {activePlatform === "reddit" && <time className="text-xs text-white/55">{date}</time>}
      </div>
    </div>;
    const backLabel = socialPanel === "explore" ? "Back to Explore" : socialPanel === "profile" ? "Back to profile" : socialPanel === "bookmarks" ? "Back to bookmarks"
      : socialPanel === "notifications" ? "Back to notifications" : socialPanel === "conversations" ? "Back to your conversations" : "Back to feed";
    const closeButton = <button type="button" aria-label={activePlatform === "x" ? backLabel : "Close comments"} disabled={sending} onClick={closeConversation} className="inline-flex size-9 shrink-0 items-center justify-center rounded-full hover:bg-white/10">
      {activePlatform === "x" ? <ArrowLeft size={20} /> : <X size={20} />}
    </button>;
    const error = reactionError && <p role="alert" className="px-4 py-2 text-xs text-rose-300">Your reaction could not be saved. Try again.</p>;

    if (activePlatform === "instagram") return <div className="grid h-[min(42rem,88dvh)] min-h-0 sm:grid-cols-[1.2fr_1fr]">
      <div className="hidden min-w-0 sm:block">{instagramMedia(post, true)}</div>
      <div className="flex min-h-0 min-w-0 flex-col bg-[#101010] sm:border-l sm:border-white/10">
        <header className="flex shrink-0 items-center justify-between gap-2 border-b border-white/10 px-4 py-2">
          {author}
          {closeButton}
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          <div className="border-b border-white/10 px-4 py-3">
            <p className="whitespace-pre-wrap break-words text-sm"><strong>{post.username}</strong> {formatDateKeysInText(post.comment)}</p>
            <div className="sm:hidden">{postPhoto(post)}</div>
            <time className="mt-2 block text-xs text-white/55">{date}</time>
          </div>
          {threadReplies("instagram")}
        </div>
        <div className="shrink-0 border-t border-white/10 px-4 pb-2">{postActions(post, true)}</div>
        {error}
        {replyComposer("instagram", replyTarget)}
      </div>
    </div>;

    if (activePlatform === "reddit") return <>
      <header className="sticky top-0 z-10 flex items-center justify-between border-b border-white/10 bg-[#18191b] px-4 py-2">
        <h2 className="text-sm font-semibold">Discussion</h2>
        {closeButton}
      </header>
      <div className="space-y-4 px-4 py-4 sm:px-6">
        {author}
        <p className="whitespace-pre-wrap break-words text-base leading-relaxed">{formatDateKeysInText(post.comment)}</p>
        {postPhoto(post)}
        {postActions(post, true)}
        {replyComposer("reddit")}
      </div>
      {error}
      <div className="sm:px-2">{threadReplies("reddit")}</div>
    </>;

    return <>
      <header className="sticky top-0 z-10 flex items-center gap-4 border-b border-white/10 bg-black/95 px-3 py-2">
        {closeButton}<h2 className="text-lg font-bold">Post</h2>
      </header>
      <div className="px-4 pb-3 pt-4">
        {author}
        <p className="mt-3 whitespace-pre-wrap break-words text-[17px] leading-relaxed">{formatDateKeysInText(post.comment)} <span className="text-sky-400">#{post.tag}</span></p>
        {postPhoto(post)}
        <time className="mt-2 block text-xs text-white/55">{date}</time>
        <div className="mt-3 border-t border-white/10">{postActions(post, true)}</div>
      </div>
      {error}
      {replyComposer("x")}
      {threadReplies("x")}
    </>;
  }

  function renderPost(storedPost: PublishedSocialPost) {
    const post = { ...storedPost, username: socialAuthorName(storedPost) };
    const time = formatSocialTimestamp(post.publishedAt, currentDate, activePlatform);
    const metrics = getPostEngagement(post);
    if (activePlatform === "instagram") return (
      <article key={post.id} className="border-b border-white/10 bg-black">
        <div className="flex items-center gap-3 px-4 py-3">
          <SocialAccountAvatar username={post.username} size={32} fallbackClassName="bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] text-xs text-white" />
          <span className="font-semibold text-white">{post.username}<PersonBadge tag={post.tag} /></span>
          <MoreHorizontal className="ml-auto text-white" size={18} />
        </div>
        {instagramMedia(post)}
        <div className="px-4 pb-3">
          {postActions(post, false, metrics)}
          {post.graphic && <p className="mt-2 text-sm text-white"><strong>{post.username}</strong> {formatDateKeysInText(post.comment)} <span className="text-pink-300">#{post.tag}</span></p>}
          <button type="button" onClick={() => openThread(post.id)} className="mt-1 block text-left text-sm text-white/60 hover:text-white">
            {metrics.replies > 0
              ? `View ${metrics.replies.toLocaleString("en-GB")} ${metrics.replies === 1 ? "comment" : "comments"}`
              : "Add a comment"}
          </button>
          <p className="mt-1 text-xs text-white/60">{time}</p>
        </div>
      </article>
    );
    return <article key={post.id} className={`flex gap-3 border-b border-white/10 px-4 py-4 ${activePlatform === "reddit" ? "bg-[#1a1a1b]" : "bg-black"}`}>
      {activePlatform === "reddit" ? votes(post.id, metrics.likes, true) : <SocialAccountAvatar username={post.username} size={40} fallbackClassName="bg-white text-sm text-black" />}
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          {activePlatform === "reddit" && <SocialAccountAvatar username={post.username} size={24} />}
          <span className="font-bold text-white">{post.username}<PersonBadge tag={post.tag} /></span>
          <span className="text-xs text-white/60">· {time}</span>
        </div>
        <p className="mt-1 whitespace-pre-line text-[15px] text-white/90">{formatDateKeysInText(post.comment)} {activePlatform === "x" && <span className="text-sky-400">#{post.tag}</span>}</p>
        {postPhoto(post)}
        {postActions(post, false, metrics)}
      </div>
    </article>;
  }
  const platformShell = activePlatform === "reddit" ? "bg-[#030303] text-white" : activePlatform === "instagram" ? "bg-black text-white" : "bg-black text-white";
  const sideNav = activePlatform === "x"
    ? ["Home", "Explore", "Notifications", "Messages", "Bookmarks", "Profile"]
    : activePlatform === "reddit"
      ? ["Home", "Explore", "Popular", "All", "Communities", "Custom Feeds", "Saved", "Profile"]
      : ["Home", "Search", "Explore", "Reels", "Messages", "Saved", "Profile"];
  const sideTone = activePlatform === "x"
    ? "text-white/75 hover:bg-white/10"
    : activePlatform === "reddit"
      ? "text-[#818384] hover:bg-[#272729]"
      : "text-white/75 hover:bg-white/10";
  const trendTone = activePlatform === "x" ? "text-sky-300" : activePlatform === "reddit" ? "text-[#ff6a32]" : "text-pink-300";
  const trendHeading = activePlatform === "x" ? "What’s happening" : activePlatform === "reddit" ? "Trending communities" : "Explore trends";
  const trendSubheading = activePlatform === "x" ? "Trends for you" : activePlatform === "reddit" ? "Popular in this community" : "What supporters are talking about";
  const platformFont = activePlatform === "x"
    ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
    : activePlatform === "reddit"
      ? '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif'
      : '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
  function renderConversationList() {
    const notifications = socialPanel === "notifications";
    const items = conversationEntries.filter(post => notifications ? post.respondsToManager : isManagerSocialEntry(post));
    return <section className="border-b border-white/10 px-4 py-4" aria-label={notifications ? "Notifications" : "Your conversations"}>
      <h2 className="text-lg font-bold">{notifications ? "Notifications" : "Your conversations"}</h2>
      <p className="mt-1 text-xs text-white/55">{notifications ? "Replies to your comments across all three platforms" : "Return to a thread from any of your comments"}</p>
      {items.length === 0 && <p className="py-6 text-sm text-white/55">{notifications ? "New replies will appear here." : "Your comments will appear here."}</p>}
      <ul className="mt-3 max-h-[65dvh] divide-y divide-white/10 overflow-y-auto">
        {items.map(post => {
          const unread = notifications && !reactions[post.id]?.read;
          return <li key={post.id}>
            <button type="button" onClick={() => openConversationEntry(post)} className={`flex w-full items-start gap-3 rounded px-3 py-3 text-left hover:bg-white/10 ${unread ? "bg-white/[0.06]" : ""}`}>
              <span className="mt-0.5 shrink-0"><PlatformLogo platform={post.platform} /></span>
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold">{notifications ? `${socialAuthorName(post)} replied to you` : post.tag} {unread && <span className="ml-1 text-sky-300">New</span>}</span>
                <span className="mt-1 line-clamp-2 break-words text-sm text-white/75">{formatDateKeysInText(post.comment)}</span>
              </span>
              <time className="shrink-0 whitespace-nowrap text-xs text-white/55">{formatSocialTimestamp(post.publishedAt, currentDate, post.platform)}</time>
            </button>
          </li>;
        })}
      </ul>
    </section>;
  }

  const savedLabel = activePlatform === "x" ? "Bookmarks" : "Saved";

  function renderBookmarks() {
    return <section aria-labelledby="social-bookmarks-heading">
      <header className="border-b border-white/10 px-4 py-4">
        <h1 id="social-bookmarks-heading" className="text-xl font-bold">{savedLabel}</h1>
      </header>
      {bookmarkedPosts.length > 0 ? bookmarkedPosts.map(renderPost) : (
        <p className="px-4 py-9 text-sm text-white/60">{storageFailed ? "Saved posts could not be loaded." : saveId && !loadedHistory ? "Loading saved posts…" : "Your saved posts will appear here."}</p>
      )}
    </section>;
  }

  function renderDesktopSearch() {
    return <div className="relative z-20" onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) setSearchDropdownOpen(false);
    }} onKeyDown={event => {
      if (event.key === "Escape") {
        setSearchDropdownOpen(false);
        event.currentTarget.querySelector("input")?.focus();
      }
      if (event.key === "ArrowDown" && searchDropdownOpen && event.target instanceof HTMLInputElement) {
        event.preventDefault();
        event.currentTarget.querySelector("button")?.focus();
      }
    }}>
      <label className="flex items-center gap-2 rounded-xl border border-white/20 bg-[#16181c] px-3 py-2.5 focus-within:border-sky-500">
        <Search size={17} aria-hidden="true" className="shrink-0 text-white/55" />
        <input type="search" aria-label="Search social posts" value={searchQuery} onFocus={() => setSearchDropdownOpen(true)}
          onChange={event => { setSearchQuery(event.target.value); setSearchDropdownOpen(true); }} placeholder="Search"
          className="min-w-0 flex-1 bg-transparent text-sm text-white outline-none placeholder:text-white/55" />
      </label>
      {searchDropdownOpen && <div className="absolute inset-x-0 top-full mt-1 max-h-80 overflow-y-auto rounded-xl border border-white/15 bg-[#16181c] py-1 shadow-xl">
        {(["team", "player", "match"] as const).map(kind => {
          const options = searchChoices.filter(choice => choice.kind === kind).slice(0, searchQuery.trim() ? 12 : 4);
          return options.length > 0 && <div key={kind}>
            <p className="px-3 py-1.5 text-xs font-semibold text-white/55">{kind === "team" ? "Teams" : kind === "player" ? "Players" : "Matches"}</p>
            {options.map(choice => <button type="button" key={choice.id} onClick={() => {
              setSearchQuery(choice.label);
              chooseSearchTarget(choice);
            }} className="block w-full break-words px-3 py-2 text-left text-sm hover:bg-white/10 focus-visible:bg-white/10">{choice.label}</button>)}
          </div>;
        })}
        {!searchChoices.length && <p className="px-3 py-2 text-sm text-white/60">No matching teams, players or matches.</p>}
      </div>}
    </div>;
  }

  function renderExplore() {
    const platformPosts = exploredPosts.filter(post => post.platform === activePlatform);
    const results = searchTarget?.kind === "match"
      ? [...platformPosts].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
      : socialSearchHistory(platformPosts.map(post => ({ ...post, date: post.publishedAt })), 12, 4);
    return <section aria-labelledby="social-explore-heading">
      <header className="space-y-3 border-b border-white/10 px-4 py-4">
        <h1 id="social-explore-heading" className="text-xl font-bold">Explore</h1>
        <div className={activePlatform === "x" ? "space-y-3 lg:hidden" : "space-y-3"}>
        <label className="block text-sm">
          Find a team, player or match
          <input type="search" value={searchQuery} onChange={event => setSearchQuery(event.target.value)} placeholder="Try Punjab Kings or PBKSvsRR" className="mt-1 block w-full rounded-lg border border-white/20 bg-[#15171c] px-3 py-2 text-white" />
        </label>
        <select aria-label="Search results" value="" onChange={event => {
          const choice = searchChoices.find(option => `${option.kind}:${option.id}` === event.target.value);
          if (choice) chooseSearchTarget(choice);
        }} className="block w-full rounded-lg border border-white/20 bg-[#15171c] px-3 py-2 text-sm text-white">
          <option value="" disabled>{searchChoices.length ? "Select a result" : "No matching teams, players or matches"}</option>
          {(["team", "player", "match"] as const).map(kind => {
            const options = searchChoices.filter(choice => choice.kind === kind).slice(0, 100);
            return options.length > 0 && <optgroup key={kind} label={kind === "team" ? "Teams" : kind === "player" ? "Players" : "Matches"}>
              {options.map(choice => <option key={choice.id} value={`${choice.kind}:${choice.id}`}>{choice.label}</option>)}
            </optgroup>;
          })}
        </select>
        </div>
      </header>
      {searchTarget && <h2 className="border-b border-white/10 px-4 py-3 text-sm font-semibold">{searchTarget.label}</h2>}
      {searchBusy ? <p role="status" className="px-4 py-6 text-sm text-white/65">Loading coverage…</p>
        : searchError ? <button type="button" onClick={() => searchTarget && chooseSearchTarget(searchTarget)} className="px-4 py-6 text-sm text-rose-300">Coverage could not be loaded. Try again</button>
        : results.length ? results.map((post, index) => <div key={post.id}>
          {index === 12 && searchTarget?.kind !== "match" && <h3 className="border-b border-white/10 px-4 py-3 text-xs font-semibold text-white/65">From the archive</h3>}
          {renderPost(post)}
        </div>)
        : searchTarget ? <p className="px-4 py-6 text-sm text-white/65">No published coverage on this platform yet.</p> : null}
    </section>;
  }

  function renderProfileReply(reply: PublishedSocialPost) {
    const original = reply.rootId ? rootsById.get(reply.rootId) : undefined;
    if (!original) return null;
    return <article key={reply.id} className="border-b border-white/10 px-4 py-4">
      <button type="button" onClick={() => openConversationEntry(reply)} className="block w-full min-w-0 rounded text-left hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4">
        <span className="flex flex-wrap items-baseline gap-x-2 text-sm font-semibold">
          {managerName}<time dateTime={reply.publishedAt} className="text-xs font-normal text-white/55">{formatSocialTimestamp(reply.publishedAt, currentDate, activePlatform)}</time>
        </span>
        <span className="mt-1 block text-xs text-white/60">In a conversation started by {socialAuthorName(original)}</span>
        <span className="mt-2 block whitespace-pre-wrap break-words text-sm text-white/90">{formatDateKeysInText(reply.comment)}</span>
        <span className="mt-2 line-clamp-2 break-words border-l-2 border-white/20 pl-2 text-xs text-white/55">{original.comment}</span>
      </button>
    </article>;
  }

  function renderProfile() {
    const reddit = activePlatform === "reddit";
    const instagram = activePlatform === "instagram";
    const handle = `${reddit ? "u/" : "@"}${hashtagSafe(managerName).toLowerCase()}`;
    const managerReplies = conversationEntries.filter(post => post.platform === activePlatform && isManagerSocialEntry(post));
    const repliesLabel = activePlatform === "x" ? "Replies" : "Comments";
    const tabs: { id: SocialProfileTab; label: string }[] = [
      ...(reddit ? [{ id: "overview" as const, label: "Overview" }] : []),
      { id: "posts", label: "Posts" },
      { id: "replies", label: repliesLabel },
    ];
    const activity = profileTab === "posts" ? managerPosts : profileTab === "replies" ? managerReplies
      : [...managerPosts, ...managerReplies].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
    const selectedClass = reddit ? "border-orange-500 text-orange-300" : instagram ? "border-white text-white" : "border-sky-500 text-white";
    return <section aria-labelledby="social-profile-heading">
      <header className="border-b border-white/10">
        {!instagram && <div className="h-24 sm:h-28" style={{ background: `linear-gradient(115deg, ${props.team.primaryColor || "#242b3d"}, #17191f 85%)` }} />}
        <div className={`flex items-center gap-4 px-4 pb-4 sm:px-5 ${instagram ? "pt-5" : "-mt-5"}`}>
          <div className={`shrink-0 rounded-full p-1 ${instagram ? "bg-gradient-to-tr from-orange-400 via-pink-600 to-violet-600" : "bg-[#15171c] ring-2 ring-white/10"}`}>
            <SocialAccountAvatar username={managerName} size={instagram ? 62 : 54} fallbackClassName="bg-[#292c36] text-xl text-white" />
          </div>
          <div className={`min-w-0 ${instagram ? "" : "pt-6"}`}>
            <h1 id="social-profile-heading" className="break-words text-xl font-bold text-white">{managerName}</h1>
            <p className="break-all text-sm text-white/55">{handle}</p>
          </div>
          {instagram && <button type="button" onClick={() => setSocialPanel("bookmarks")} className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-2.5 py-2 text-sm font-medium hover:bg-white/20"><Bookmark size={16} /> Saved</button>}
        </div>
        <div className="flex flex-wrap gap-x-4 gap-y-1 px-4 pb-4 text-sm text-white/60 sm:px-5">
          <span>{props.team.name}</span>
          <span><strong className="text-white">{managerPosts.length}</strong> {managerPosts.length === 1 ? "post" : "posts"}</span>
          <span><strong className="text-white">{managerReplies.length}</strong> {activePlatform === "x" ? (managerReplies.length === 1 ? "reply" : "replies") : (managerReplies.length === 1 ? "comment" : "comments")}</span>
        </div>
      </header>
      <nav aria-label="Profile activity" className="flex border-b border-white/10">
        {tabs.map(tab => <button key={tab.id} type="button" aria-pressed={profileTab === tab.id} onClick={() => setProfileTab(tab.id)} className={`flex-1 border-b-2 px-2 py-3 text-sm font-semibold hover:bg-white/5 ${profileTab === tab.id ? selectedClass : "border-transparent text-white/55"}`}>{tab.label}</button>)}
      </nav>
      {activity.length === 0 ? (
        <p className="px-4 py-9 text-sm text-white/60">{storageFailed ? "Profile activity could not be loaded." : saveId && !loadedHistory ? "Loading profile…" : profileTab === "overview" ? "Your posts and comments will appear here." : profileTab === "posts" ? "Your posts will appear here." : `Your ${repliesLabel.toLowerCase()} will appear here.`}</p>
      ) : instagram && profileTab === "posts" ? (
        <div className="grid grid-cols-3 gap-1 p-1">
          {activity.map(post => <button type="button" key={post.id} onClick={() => openThread(post.id)} className="aspect-square overflow-hidden rounded-sm bg-gradient-to-br from-[#2d1a31] to-[#19162a] p-2 text-center text-xs font-semibold hover:brightness-125 sm:p-4 sm:text-sm"><span className="line-clamp-4 break-words">{formatDateKeysInText(post.graphic?.title ?? post.comment)}</span></button>)}
        </div>
      ) : activity.map(post => post.parentId ? renderProfileReply(post) : renderPost(post))}
    </section>;
  }

  return <div style={{ fontFamily: platformFont }} className={`fixed-external-ui relative min-h-full overflow-y-auto ${platformShell}`}><div className="relative mx-auto min-h-full max-w-[1400px] px-3 sm:px-5">{switcher}<div className={`grid grid-cols-1 gap-5 pt-0 lg:grid-cols-[190px_minmax(0,680px)_240px] ${activePlatform === "reddit" ? "lg:gap-4" : activePlatform === "instagram" ? "lg:gap-8" : ""}`}>
    <aside className="hidden lg:block lg:pt-8"><div className="sticky top-5 space-y-1">{sideNav.map(item => {
      const destination = item === "Home" ? "feed" : item === "Notifications" ? "notifications"
        : item === savedLabel ? "bookmarks" : item === "Profile" ? "profile"
        : item === "Explore" || item === "Search" ? "explore" : undefined;
      const selected = destination === socialPanel;
      return <button key={item} type="button" aria-current={selected ? "page" : undefined} onClick={destination ? () => setSocialPanel(destination) : undefined} className={`flex w-full items-center gap-4 rounded-full px-4 py-3 text-left text-[15px] transition ${selected ? (activePlatform === "reddit" ? "bg-[#272729] font-bold text-white" : "bg-white/10 font-bold text-white") : sideTone}`}>{navIcon(item, activePlatform)}{item}</button>;
    })}{activePlatform === "x" && <button type="button" className="mt-4 w-full rounded-full bg-sky-500 px-4 py-3 text-sm font-bold text-white">Post</button>}{activePlatform === "reddit" && <button type="button" className="mt-4 flex w-full items-center justify-center gap-2 rounded-full bg-[#ff4500] px-4 py-3 text-sm font-bold text-white"><PlusIcon /> Create</button>}{activePlatform === "instagram" && <button type="button" className="mt-4 flex w-full items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] px-4 py-3 text-sm font-bold text-white"><Camera size={17} /> Create</button>}</div></aside>
    <section className="min-w-0">
    {socialPanel === "feed" && activePlatform === "reddit" && <header className="border-b border-white/10 bg-[#1a1a1b] px-5 py-4"><p className="text-xs text-[#818384]">Home / r/{props.team.shortName.toLowerCase()}fans</p><div className="mt-1 flex items-center gap-2"><h1 className="text-2xl font-bold">u/{officialHandle}</h1><OfficialBadge /></div><p className="mt-1 text-sm text-[#818384]">Official {props.team.shortName} squad updates and analysis</p></header>}
    {socialPanel === "feed" && activePlatform === "x" && <header className="sticky top-0 z-10 border-b border-white/10 bg-black/85 px-5 py-4 backdrop-blur"><div className="flex items-center gap-3"><PlatformLogo platform="x" size={22} /><h1 className="text-xl font-bold">Home</h1></div><div className="mt-3 flex gap-8 text-sm font-bold"><span className="border-b-2 border-sky-400 pb-3 text-white">For you</span><span className="text-white/45">Following</span></div></header>}
    {socialPanel === "feed" && activePlatform === "instagram" && <header className="sticky top-0 z-10 border-b border-white/10 bg-black/90 px-5 py-4 backdrop-blur"><div className="flex items-center justify-between"><h1 className="text-2xl font-semibold tracking-tight">Instagram</h1><div className="flex gap-4 text-xl">♡　✉</div></div><div className="mt-4 flex items-center gap-3"><div className="flex size-12 items-center justify-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] font-bold">{props.team.shortName[0]}</div><div><div className="flex items-center gap-1"><p className="font-bold">{officialHandle}</p><OfficialBadge /></div><p className="text-xs text-white/55">Official {props.team.shortName} account · {feed.posts.length} posts</p></div></div></header>}
    <main>
      <nav aria-label="Social conversations" className="flex flex-wrap gap-1 border-b border-white/10 px-4 py-1.5 text-xs">
        {([['feed', 'Feed'], ['notifications', 'Notifications'], ['conversations', 'Your conversations'], ['explore', 'Explore'], ['bookmarks', savedLabel], ['profile', 'Profile']] as const).map(([panel, label]) => <button type="button" key={panel} aria-pressed={socialPanel === panel} onClick={() => setSocialPanel(panel)} className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 ${panel === "bookmarks" || panel === "profile" || panel === "explore" ? "lg:hidden" : ""} ${socialPanel === panel ? "bg-white/15 font-bold" : "text-white/65 hover:bg-white/10"}`}>
          {label}{panel === "notifications" && unreadReplies > 0 && <span className="rounded-full bg-sky-500 px-1.5 text-black">{unreadReplies}</span>}
        </button>)}
      </nav>
      {reactionError && !thread && <p role="alert" className="sticky top-0 z-10 bg-[#16181c] px-4 py-2 text-sm text-rose-300">Your reaction could not be saved. Try again.</p>}
      {(socialPanel === "notifications" || socialPanel === "conversations") && renderConversationList()}
      {socialPanel === "bookmarks" && renderBookmarks()}
      {socialPanel === "profile" && renderProfile()}
      {socialPanel === "explore" && renderExplore()}
      {socialPanel === "feed" && <div>
      {activePlatform === "x" && <div className="border-b border-white/10 bg-black px-4 py-4"><div className="flex gap-3"><div className="flex size-10 shrink-0 items-center justify-center rounded-full bg-white font-bold text-black">{props.team.shortName[0]}</div><div className="min-w-0 flex-1"><div className="min-h-12 rounded-xl border border-white/10 px-3 py-3 text-[15px] text-white/45">What is happening?!</div><div className="mt-3 flex items-center justify-between"><div className="flex gap-4 text-sky-400"><Image size={18} /><Video size={18} /><Smile size={18} /><CalendarDays size={18} /></div><button type="button" className="rounded-full bg-sky-500 px-5 py-2 text-sm font-bold text-white">Post</button></div></div></div></div>}
      {activePlatform === "reddit" && <div className="border-b border-[#343536] bg-[#1a1a1b] p-3"><div className="rounded-md border border-[#343536] bg-[#0f0f10] px-4 py-3 text-sm text-[#818384]">Create a post in r/{props.team.shortName.toLowerCase()}fans</div><div className="mt-2 flex gap-2"><button type="button" className="flex items-center gap-2 rounded-full border border-[#343536] px-3 py-2 text-xs font-bold text-white"><Image size={16} /> Image</button><button type="button" className="flex items-center gap-2 rounded-full border border-[#343536] px-3 py-2 text-xs font-bold text-white"><Video size={16} /> Link</button><button type="button" className="ml-auto rounded-full bg-[#ff4500] px-4 py-2 text-xs font-bold text-white">Create post</button></div></div>}
      {activePlatform === "instagram" && <div className="border-b border-white/10 bg-black px-4 py-4"><div className="mb-4 flex gap-4 overflow-hidden"><div className="flex shrink-0 flex-col items-center gap-1 text-[10px] text-white/65"><div className="flex size-16 items-center justify-center rounded-full border-2 border-pink-500 bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] text-xl font-bold">+</div><span>Your story</span></div><div className="flex shrink-0 flex-col items-center gap-1 text-[10px] text-white/65"><div className="flex size-16 items-center justify-center rounded-full border-2 border-pink-500 bg-white/10"><Camera size={22} /></div><span>Supporters</span></div></div><div className="flex items-center gap-3 border-t border-white/10 pt-3"><div className="flex size-9 items-center justify-center rounded-full bg-gradient-to-tr from-[#f09433] via-[#dc2743] to-[#bc1888] font-bold">{props.team.shortName[0]}</div><span className="flex-1 text-sm text-white/45">Share a photo or thought...</span><button type="button" className="rounded-lg bg-gradient-to-r from-[#f09433] via-[#dc2743] to-[#bc1888] px-4 py-2 text-xs font-bold">Share</button></div></div>}
      {visiblePosts.length ? visiblePosts.map(renderPost) : empty}
      <div ref={feedEnd} aria-hidden="true" />
      </div>}
      {thread && (
        <dialog
          ref={threadDialog}
          onCancel={event => { event.preventDefault(); closeConversation(); }}
          onClick={event => { if (event.target === event.currentTarget) closeConversation(); }}
          aria-label={activePlatform === "x" ? "Post conversation" : activePlatform === "reddit" ? "Reddit discussion" : "Instagram comments"}
          className={`fixed inset-0 m-auto max-h-[88dvh] max-w-[calc(100%-1.5rem)] overflow-y-auto overscroll-contain border border-white/15 p-0 text-white backdrop:bg-black/75 ${activePlatform === "instagram" ? "w-[58rem] overflow-hidden rounded-xl bg-[#101010]" : activePlatform === "reddit" ? "w-[48rem] rounded-2xl bg-[#18191b]" : "w-[36rem] rounded-xl bg-black"}`}
        >
          {renderConversation(thread)}
        </dialog>
      )}
    </main>
    </section>
    <aside className="hidden lg:block lg:pt-8"><div className="sticky top-5 space-y-4">
      {activePlatform === "x" && renderDesktopSearch()}
      {socialPanel === "feed" && <div className={`overflow-hidden rounded-2xl border ${activePlatform === "reddit" ? "border-[#343536] bg-[#1a1a1b]" : activePlatform === "instagram" ? "border-white/10 bg-[#121212]" : "border-white/10 bg-[#16181c]"}`}><div className="border-b border-white/10 px-4 py-3"><p className="text-lg font-bold">{trendHeading}</p><p className="mt-1 text-xs text-white/45">{trendSubheading}</p></div>{trending.length ? trending.map(([tag, count]) => <button key={tag} type="button" onClick={() => setSelectedTrend(selectedTrend === tag ? null : tag)} className={`block w-full border-b border-white/5 px-4 py-3 text-left transition ${selectedTrend === tag ? "bg-white/10" : "hover:bg-white/10"}`}><p className={`text-sm font-bold ${trendTone}`}>#{tag}</p><p className="mt-1 text-xs text-white/45">{count} posts on {activePlatform === "x" ? "X" : activePlatform === "reddit" ? "Reddit" : "Instagram"}</p></button>) : <p className="p-4 text-xs text-white/45">No topics trending yet.</p>}{selectedTrend && <button type="button" onClick={() => setSelectedTrend(null)} className="w-full px-4 py-3 text-left text-xs font-bold text-white/60 hover:text-white">Clear trending filter</button>}</div>}
    </div></aside>
  </div></div></div>;
}
