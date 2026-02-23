export async function createPost() {
  const data = new FormData(document.getElementById("post-form"));
  const content = escapeHtml(data.get("content"));
  data.set("content", content);


  if (data.get("category").trim().length == 0 || data.get("content").trim().length == 0) {
    alert("entered text can't be only space");
  } else {
    try {
      const response = await fetch("/create_post", {
        method: "POST",
        body: data,
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      alert("Post created successfully!");
      fetchPosts(); // Refresh posts
    } catch (error) {
      console.log(`Post creation failed: ${error}`);
    }
  }
}

export async function fetchPosts() {
  try {
    const response = await fetch("/fetch_posts", {
      method: "GET",
    });

    if (!response.ok) {
      throw new Error("Failed to fetch posts");
    }

    const posts = await response.json();
    displayPosts(posts);
  } catch (error) {
    console.error("Error fetching posts:", error);
  }
}

export async function createComment(postId) {
  const data = new FormData(document.getElementById(`comment-form-${postId}`));
  const content = escapeHtml(data.get("content"));
  data.set("content", content);
  data.append("post_id", postId);
  if (data.get("content").trim().length == 0) {
    alert("entered text can't be only space");
  } else {
    try {
      const response = await fetch("/comment_post", {
        method: "POST",
        body: data,
      });

      if (!response.ok) {
        const error = await response.text();
        throw new Error(error);
      }

      // Clear the comment input field after successful posting
      const commentInput = document.querySelector(`#comment-form-${postId} textarea[name="content"]`);
      commentInput.value = '';

      fetchComments(postId); // Refresh comments
    } catch (error) {
      console.log(`Comment creation failed: ${error}`);
    }
  }
}



export async function fetchComments(postId) {
  try {
    const response = await fetch(`/fetch_comments?post_id=${postId}`, {
      method: "GET",
      headers: {
        'Accept': 'application/json',
      },
    });

    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }

    const comments = await response.json();
    displayComments(postId, comments);
  } catch (error) {
    console.error("Error fetching comments:", error);
    const commentsContainer = document.getElementById(`comments-${postId}`);
    commentsContainer.innerHTML = '<p>Failed to load comments. Please try again later.</p>';
  }
}


export function displayPosts(posts) {
  const postsContainer = document.getElementById("posts");
  postsContainer.innerHTML = "";

  posts.forEach((post) => {
    const postElement = document.createElement("div");
    postElement.className = "post";
    postElement.innerHTML = `
      <div class="post-content">
        <h3>${escapeHtml(post.category)}</h3>
        <p>${escapeHtml(post.content)}</p>
        <p><small>Posted by ${escapeHtml(post.nickname)} on ${new Date(post.created_at).toLocaleString()}</small></p>
      </small></p>
      </div>
      <div id="comments-section-${post.id}" class="comments-section" style="display: none;">
        <form id="comment-form-${post.id}">
          <textarea name="content" placeholder="Add a comment" required></textarea>
          <button class="main-button" type="submit">Post Comment</button>
        </form>
        <div id="comments-${post.id}" class="comments-container"></div>
      </div>
    `;
    postsContainer.appendChild(postElement);

    const postContent = postElement.querySelector('.post-content');
    postContent.addEventListener("click", () => {
      toggleComments(post.id);
    });

    const commentsSection = postElement.querySelector('.comments-section');
    commentsSection.addEventListener("click", (e) => {
      e.stopPropagation();
    });

    document
      .getElementById(`comment-form-${post.id}`)
      .addEventListener("submit", (e) => {
        e.preventDefault();
        createComment(post.id);
      });
  });
}



export function displayComments(postId, comments) {
  const commentsContainer = document.getElementById(`comments-${postId}`);
  commentsContainer.innerHTML = "";

  if (!comments || comments.length === 0) {
    commentsContainer.innerHTML = "<p>No comments yet.</p>";
    return;
  }

  comments.forEach((comment) => {
    const commentElement = document.createElement("div");
    commentElement.className = "comment";
    commentElement.innerHTML = `
      <p>${escapeHtml(comment.content)}</p>
      <p><small>Commented by ${escapeHtml(comment.nickname)} on ${new Date(comment.created_at).toLocaleString()}</small></p>
    `;
    commentsContainer.appendChild(commentElement);
  });
}

// function sanitizeInput(input) {
//   // Remove any HTML tags
//   return input.replace(/<[^>]*>/g, '');
// }

// // Example usage
// const inputField = document.getElementById('myInput');

// inputField.addEventListener('input', function() {
//   inputField.value = sanitizeInput(inputField.value);
// });

// function sanitizeInput(input) {
//     // Create a textarea element
//     const textarea = document.createElement('textarea');
//     // Set its value to the user input
//     textarea.value = input;
//     // Return the encoded HTML
//     return textarea.value;
// }

// // Usage
// const userInput = "<script>alert('XSS');</script>";
// const safeInput = sanitizeInput(userInput);
// console.log(safeInput); // Outputs: <script>alert('XSS');</script>

function escapeHtml(unsafe) {
  return unsafe
       .replace(/</g, "&lt;") //<
       .replace(/>/g, "&gt;") //>
}

window.toggleComments = function (postId, event) {
  const commentsSection = document.getElementById(`comments-section-${postId}`);
  const postsContainer = document.getElementById("posts");
  const toggleButton = postsContainer.querySelector(`.main-button[onclick="toggleComments(${postId})"]`);

  // Check if the click event originated from within the comments section
  if (event && commentsSection.contains(event.target)) {
    return; // Do nothing if the click was inside the comments section
  }

  if (commentsSection.style.display === "none") {
    // Show the comments section
    commentsSection.style.display = "block";
    fetchComments(postId); // Fetch comments when the section is expanded

    // Change button text to "Hide Comments"
    if (toggleButton) {
      toggleButton.textContent = "Hide Comments";
    }
  } else {
    // Hide the comments section
    commentsSection.style.display = "none";

    // Change button text back to "View Comments"
    if (toggleButton) {
      toggleButton.textContent = "View Comments";
    }
  }
};

