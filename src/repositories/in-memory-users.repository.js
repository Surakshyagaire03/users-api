import { InMemoryRepository } from './in-memory.repository.js';

export class InMemoryUsersRepository extends InMemoryRepository {
  findByEmail(email) {
    return this.findOne((user) => user.email === email.toLowerCase());
  }

  findByGithubId(githubId) {
    return this.findOne((user) => user.githubId === githubId);
  }
}
