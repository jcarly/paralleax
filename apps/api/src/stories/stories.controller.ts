import { Body, Controller, Delete, HttpCode, Param, Patch, Post } from '@nestjs/common';
import {
  CreateCharacterDto,
  CreateCharacterItemDto,
  CreateCharacterStatDto,
  CreateGraphDecorationDto,
  CreateGroupDto,
  CreateInteractionDto,
  CreateItemDefinitionDto,
  CreateLocationDto,
  CreateStatAssignmentDto,
  CreateStatDefinitionDto,
  CreateTriggerDto,
  MoveItemInstanceDto,
  UpdateCharacterDto,
  UpdateCharacterStatDto,
  UpdateGraphDecorationDto,
  UpdateGroupDto,
  UpdateInteractionDto,
  UpdateItemDefinitionDto,
  UpdateLocationDto,
  UpdateStatAssignmentDto,
  UpdateStatDefinitionDto,
  UpdateStoryDto,
  UpdateStoryGraphPositionsDto,
  UpdateTriggerDto,
} from './dto/stories.dto';
import { StoriesService } from './stories.service';
import { CurrentUser, type RequestUser } from '../auth/auth.decorators';
import { STORY_MUTATION_RATE_LIMIT } from './story-controller.constants';
import { Throttle } from '@nestjs/throttler';

type CharacterStatRouteParams = { storyId: string; characterId: string; statId: string };
type TriggerRouteParams = { storyId: string; interactionId: string; triggerId: string };

@Throttle({ default: { limit: STORY_MUTATION_RATE_LIMIT, ttl: 60_000 } })
@Controller('stories')
export class StoriesController {
  constructor(private readonly stories: StoriesService) {}

  @Patch(':storyId') update(
    @Param('storyId') id: string,
    @Body() input: UpdateStoryDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateStory(id, input, user.id);
  }

  @Delete(':storyId')
  @HttpCode(204)
  delete(@Param('storyId') id: string, @CurrentUser() user: RequestUser) {
    return this.stories.delete(id, user.id);
  }

  @Post(':storyId/interactions') createInteraction(
    @Param('storyId') id: string,
    @Body() input: CreateInteractionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createInteraction(id, input, user.id);
  }

  @Post(':storyId/groups') createGroup(
    @Param('storyId') id: string,
    @Body() input: CreateGroupDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createGroup(id, input, user.id);
  }

  @Patch(':storyId/groups/:groupId') updateGroup(
    @Param('storyId') id: string,
    @Param('groupId') groupId: string,
    @Body() input: UpdateGroupDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateGroup(id, groupId, input, user.id);
  }

  @Delete(':storyId/groups/:groupId') deleteGroup(
    @Param('storyId') id: string,
    @Param('groupId') groupId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteGroup(id, groupId, user.id);
  }

  @Patch(':storyId/graph/positions') updateGraphPositions(
    @Param('storyId') storyId: string,
    @Body() input: UpdateStoryGraphPositionsDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateGraphPositions(storyId, input, user.id);
  }

  @Patch(':storyId/interactions/:interactionId') updateInteraction(
    @Param('storyId') storyId: string,
    @Param('interactionId') interactionId: string,
    @Body() input: UpdateInteractionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateInteraction(storyId, interactionId, input, user.id);
  }

  @Delete(':storyId/interactions/:interactionId') deleteInteraction(
    @Param('storyId') storyId: string,
    @Param('interactionId') interactionId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteInteraction(storyId, interactionId, user.id);
  }

  @Post(':storyId/graph-decorations') createGraphDecoration(
    @Param('storyId') storyId: string,
    @Body() input: CreateGraphDecorationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createGraphDecoration(storyId, input, user.id);
  }

  @Patch(':storyId/graph-decorations/:decorationId') updateGraphDecoration(
    @Param('storyId') storyId: string,
    @Param('decorationId') decorationId: string,
    @Body() input: UpdateGraphDecorationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateGraphDecoration(storyId, decorationId, input, user.id);
  }

  @Delete(':storyId/graph-decorations/:decorationId') deleteGraphDecoration(
    @Param('storyId') storyId: string,
    @Param('decorationId') decorationId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteGraphDecoration(storyId, decorationId, user.id);
  }

  @Post(':storyId/locations') createLocation(
    @Param('storyId') storyId: string,
    @Body() input: CreateLocationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createLocation(storyId, input, user.id);
  }

  @Patch(':storyId/locations/:locationId') updateLocation(
    @Param('storyId') storyId: string,
    @Param('locationId') locationId: string,
    @Body() input: UpdateLocationDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateLocation(storyId, locationId, input, user.id);
  }

  @Post(':storyId/characters') createCharacter(
    @Param('storyId') storyId: string,
    @Body() input: CreateCharacterDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createCharacter(storyId, input, user.id);
  }

  @Post(':storyId/stat-definitions') createStatDefinition(
    @Param('storyId') storyId: string,
    @Body() input: CreateStatDefinitionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createStatDefinition(storyId, input, user.id);
  }

  @Post(':storyId/stats') createStatAssignment(
    @Param('storyId') storyId: string,
    @Body() input: CreateStatAssignmentDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createStatAssignment(storyId, input, user.id);
  }

  @Patch(':storyId/stats/:statId') updateStatAssignment(
    @Param('storyId') storyId: string,
    @Param('statId') statId: string,
    @Body() input: UpdateStatAssignmentDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateStatAssignment(storyId, statId, input, user.id);
  }

  @Delete(':storyId/stats/:statId') deleteStatAssignment(
    @Param('storyId') storyId: string,
    @Param('statId') statId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteStatAssignment(storyId, statId, user.id);
  }

  @Post(':storyId/item-definitions') createItemDefinition(
    @Param('storyId') storyId: string,
    @Body() input: CreateItemDefinitionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createItemDefinition(storyId, input, user.id);
  }

  @Patch(':storyId/item-definitions/:itemDefinitionId') updateItemDefinition(
    @Param('storyId') storyId: string,
    @Param('itemDefinitionId') itemDefinitionId: string,
    @Body() input: UpdateItemDefinitionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateItemDefinition(storyId, itemDefinitionId, input, user.id);
  }

  @Patch(':storyId/stat-definitions/:statDefinitionId') updateStatDefinition(
    @Param('storyId') storyId: string,
    @Param('statDefinitionId') statDefinitionId: string,
    @Body() input: UpdateStatDefinitionDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateStatDefinition(storyId, statDefinitionId, input, user.id);
  }

  @Delete(':storyId/stat-definitions/:statDefinitionId') deleteStatDefinition(
    @Param('storyId') storyId: string,
    @Param('statDefinitionId') statDefinitionId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteStatDefinition(storyId, statDefinitionId, user.id);
  }

  @Patch(':storyId/characters/:characterId') updateCharacter(
    @Param('storyId') storyId: string,
    @Param('characterId') characterId: string,
    @Body() input: UpdateCharacterDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.updateCharacter(storyId, characterId, input, user.id);
  }

  @Post(':storyId/characters/:characterId/stats') createCharacterStat(
    @Param('storyId') storyId: string,
    @Param('characterId') characterId: string,
    @Body() input: CreateCharacterStatDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createCharacterStat(storyId, characterId, input, user.id);
  }

  @Post(':storyId/characters/:characterId/items') createCharacterItem(
    @Param('storyId') storyId: string,
    @Param('characterId') characterId: string,
    @Body() input: CreateCharacterItemDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.createCharacterItem(storyId, characterId, input, user.id);
  }

  @Patch(':storyId/characters/:characterId/stats/:statId') updateCharacterStat(
    @Param() params: CharacterStatRouteParams,
    @Body() input: UpdateCharacterStatDto,
    @CurrentUser() user: RequestUser,
  ) {
    const { storyId, characterId, statId } = params;
    return this.stories.updateCharacterStat(storyId, characterId, statId, input, user.id);
  }

  @Delete(':storyId/characters/:characterId/stats/:statId') deleteCharacterStat(
    @Param('storyId') storyId: string,
    @Param('characterId') characterId: string,
    @Param('statId') statId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteCharacterStat(storyId, characterId, statId, user.id);
  }

  @Delete(':storyId/characters/:characterId/items/:itemId') deleteCharacterItem(
    @Param('storyId') storyId: string,
    @Param('characterId') characterId: string,
    @Param('itemId') itemId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteCharacterItem(storyId, characterId, itemId, user.id);
  }

  @Patch(':storyId/items/:itemId/placement') moveItemInstance(
    @Param('storyId') storyId: string,
    @Param('itemId') itemId: string,
    @Body() input: MoveItemInstanceDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.moveItemInstance(storyId, itemId, input, user.id);
  }

  @Post(':storyId/interactions/:interactionId/triggers') addTrigger(
    @Param('storyId') storyId: string,
    @Param('interactionId') interactionId: string,
    @Body() input: CreateTriggerDto,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.addTrigger(storyId, interactionId, input, user.id);
  }

  @Patch(':storyId/interactions/:interactionId/triggers/:triggerId') updateTrigger(
    @Param() params: TriggerRouteParams,
    @Body() input: UpdateTriggerDto,
    @CurrentUser() user: RequestUser,
  ) {
    const { storyId, interactionId, triggerId } = params;
    return this.stories.updateTrigger(storyId, interactionId, triggerId, input, user.id);
  }

  @Delete(':storyId/interactions/:interactionId/triggers/:triggerId') deleteTrigger(
    @Param('storyId') storyId: string,
    @Param('interactionId') interactionId: string,
    @Param('triggerId') triggerId: string,
    @CurrentUser() user: RequestUser,
  ) {
    return this.stories.deleteTrigger(storyId, interactionId, triggerId, user.id);
  }
}

export { STORY_MUTATION_RATE_LIMIT, STORY_READ_RATE_LIMIT } from './story-controller.constants';
