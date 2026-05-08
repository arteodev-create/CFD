import { CivicService } from '@services/civic.service';

export const civicApi = {
  toggleFollow: CivicService.toggleFollow,
  getRelationshipStatus: CivicService.getRelationshipStatus,
  getFollowers: CivicService.getFollowers,
  getFollowing: CivicService.getFollowing,
  toggleReaction: CivicService.toggleReaction,
  reportPost: CivicService.reportPost,
  blockUser: CivicService.blockUser,
  muteUser: CivicService.muteUser,
  hidePost: CivicService.hidePost,
  notInterested: CivicService.notInterested,
  undoPostFeedback: CivicService.undoPostFeedback,
};
